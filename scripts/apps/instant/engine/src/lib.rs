//! SwiftPeek's engine behind a few functions that a web page can call. Requests and
//! answers are JSON. The page keeps the files in a WASI file system.
use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, PoisonError};

use serde_json::{Value as Json, json};
use swiftpeek_engine::{Engine, Input};
use swiftpeek_layout::Point;
use swiftpeek_protocol::{Outcome, parse_request};
use swiftpeek_text::{FallbackFile, FallbackFont, FallbackFonts, install_fallback_fonts};

struct Host {
    engine: Engine,
    answer: Vec<u8>,
    pixels: Vec<u8>,
}

/// The fonts that the page has brought, and the names of those that a text asked for.
#[derive(Default)]
struct PageFonts {
    /// The file, and whether it is Apple's own font and not one that stands in for it.
    files: BTreeMap<&'static str, (Arc<Vec<u8>>, bool)>,
    asked: BTreeSet<&'static str>,
}

static FONTS: Mutex<Option<PageFonts>> = Mutex::new(None);

fn fonts<R>(f: impl FnOnce(&mut PageFonts) -> R) -> R {
    let mut fonts = FONTS.lock().unwrap_or_else(PoisonError::into_inner);
    f(fonts.get_or_insert_with(PageFonts::default))
}

/// The page's name of a font. It has none for emoji and rare symbols yet.
const fn font_name(font: FallbackFont) -> Option<&'static str> {
    match font {
        FallbackFont::Japanese | FallbackFont::SimplifiedChinese | FallbackFont::TraditionalChinese => Some("han"),
        FallbackFont::Korean => Some("korean"),
        FallbackFont::Monospaced => Some("mono"),
        FallbackFont::Rounded => Some("rounded"),
        FallbackFont::Serif => Some("serif"),
        FallbackFont::System => Some("system"),
        _ => None,
    }
}

struct FromPage;

impl FallbackFonts for FromPage {
    fn font(&self, font: FallbackFont, _bold: bool) -> Option<FallbackFile> {
        let name = font_name(font)?;
        fonts(|f| {
            let file = f.files.get(name).cloned();
            // The page brings another font for plain text without being asked.
            if file.is_none() && name != "system" {
                f.asked.insert(name);
            }
            file.map(|(bytes, own)| {
                let file = FallbackFile::new(bytes, 0);
                if own { file.own() } else { file }
            })
        })
    }
}

thread_local! {
    static HOST: RefCell<Option<Host>> = const { RefCell::new(None) };
}

fn with<R>(f: impl FnOnce(&mut Host) -> R) -> R {
    HOST.with(|host| {
        f(host.borrow_mut().get_or_insert_with(|| {
            install_fallback_fonts(Arc::new(FromPage));
            Host {
                engine: Engine::new(PathBuf::from("/project")),
                answer: Vec::new(),
                pixels: Vec::new(),
            }
        }))
    })
}

fn outcome(out: &Outcome) -> Json {
    json!({ "summary": out.summary, "data": out.data, "error": out.is_error })
}

fn failed(message: &str) -> Json {
    json!({ "summary": message, "data": {}, "error": true })
}

/// What the page needs to draw around the pixels.
fn state(engine: &Engine) -> Json {
    let view = engine.view();
    json!({
        "generation": view.generation,
        "stale": view.stale,
        "title": view.title,
        "previews": view.previews,
        "preview": view.preview,
        "fonts": fonts(|f| f.asked.iter().copied().collect::<Vec<_>>()),
        "clock": view.clock,
        "editing": view.editing,
        "caret": view.caret.map(|r| [r.x, r.y, r.width, r.height]),
    })
}

fn number(args: &Json, key: &str) -> f32 {
    args.get(key).and_then(Json::as_f64).unwrap_or(0.0) as f32
}

fn input(engine: &mut Engine, args: &Json) -> Json {
    let at = Point::new(number(args, "x"), number(args, "y"));
    let input = match args.get("kind").and_then(Json::as_str).unwrap_or_default() {
        "tap" => Input::Tap(at),
        "begin" => Input::TouchBegin { at, held: f64::from(number(args, "held")) },
        "move" => Input::Drag {
            from: Point::new(number(args, "fromX"), number(args, "fromY")),
            to: at,
        },
        "end" => Input::TouchEnd(at),
        "hold" => Input::LongPress { at, seconds: f64::from(number(args, "held")) },
        "wheel" => Input::Wheel { at, dx: number(args, "dx"), dy: number(args, "dy") },
        "crown" => Input::Crown(number(args, "by")),
        "page" => Input::Page {
            at,
            vertical: args.get("vertical").and_then(Json::as_bool).unwrap_or(false),
            forward: args.get("forward").and_then(Json::as_bool).unwrap_or(true),
        },
        "focus" => Input::Focus(args.get("path").and_then(Json::as_str).map(str::to_owned)),
        "command" => {
            let word = |key| args.get(key).and_then(Json::as_str).unwrap_or_default().to_owned();
            Input::Command(word("name"), word("side"))
        }
        "wait" => Input::Wait(f64::from(number(args, "ms"))),
        "text" => Input::Text(args.get("text").and_then(Json::as_str).unwrap_or_default().to_owned()),
        _ => return failed("Unknown input"),
    };
    outcome(&engine.input(input))
}

fn settings(args: &Json) -> Json {
    use swiftpeek_runtime::phone;
    let on = |key: &str| args.get(key).and_then(Json::as_bool).unwrap_or(false);
    let tint = args.get("tint").and_then(Json::as_u64).unwrap_or(0);
    phone::choose(phone::Chosen {
        reduce_motion: on("motion"),
        reduce_transparency: on("transparency"),
        increase_contrast: on("contrast"),
        bold: on("bold"),
        without_color: on("colour"),
        tint: u32::try_from(tint).unwrap_or(100),
    });
    // `true` is the time of the computer, and a number the time at which the phone's stands still.
    match args.get("clock").and_then(Json::as_f64) {
        Some(at) => {
            phone::stand_still_at(at);
            phone::use_clock(false);
        }
        None => phone::use_clock(on("clock")),
    }
    // Each zone is a list of `[since, seconds ahead of UTC]`, which the page reads from the browser.
    for (name, changes) in args.get("zones").and_then(Json::as_object).into_iter().flatten() {
        let changes = changes.as_array().into_iter().flatten();
        let changes = changes.filter_map(|c| Some((c.get(0)?.as_f64()?, c.get(1)?.as_i64()?)));
        phone::add_zone(name, changes.collect());
    }
    match args.get("zone").and_then(Json::as_str) {
        Some(zone) if !phone::set_zone(zone) => failed("Unknown zone"),
        _ => json!({ "summary": "", "data": {}, "error": false }),
    }
}

/// Room for a request of `len` bytes, which `call` takes back.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    let mut bytes = std::mem::ManuallyDrop::new(vec![0_u8; len].into_boxed_slice());
    bytes.as_mut_ptr()
}

/// Takes a font file at `ptr`, `kind` being its place in the page's list, and draws the
/// screen again with it. An empty file says that there is none. `own` is not 0 for Apple's font.
///
/// # Safety
/// `ptr` and `len` come from `reserve`, and are used once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn font(kind: usize, ptr: *mut u8, len: usize, own: usize) {
    // SAFETY: the page passes back what `reserve` gave it.
    let bytes = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) };
    let Some(name) = ["han", "korean", "mono", "rounded", "serif", "system"].get(kind).copied() else { return };
    fonts(|f| {
        f.asked.remove(name);
        if bytes.is_empty() {
            f.files.remove(name);
        } else {
            f.files.insert(name, (Arc::new(bytes.into_vec()), own != 0));
        }
    });
    with(|host| host.engine.refresh_fonts());
}

/// Draws the symbols of the pack at `ptr` from now on, or the built-in ones without one. Returns 0
/// when it cannot be read.
///
/// # Safety
/// `ptr` and `len` come from `reserve`, and are used once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn symbols(ptr: *mut u8, len: usize) -> usize {
    // SAFETY: the page passes back what `reserve` gave it.
    let bytes = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) };
    let read = swiftpeek_symbols::pack::install(bytes.into_vec());
    with(|host| host.engine.refresh_fonts());
    usize::from(read)
}

/// Runs the request at `ptr` and returns the length of the answer.
///
/// # Safety
/// `ptr` and `len` come from `reserve`, and are used once.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn call(ptr: *mut u8, len: usize) -> usize {
    // SAFETY: the page passes back what `reserve` gave it.
    let bytes = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) };
    let request: Json = serde_json::from_slice(&bytes).unwrap_or_default();
    let args = request.get("args").cloned().unwrap_or_else(|| json!({}));
    with(|host| {
        let mut answer = match request.get("name").and_then(Json::as_str).unwrap_or_default() {
            "input" => input(&mut host.engine, &args),
            // Which `#if os(…)` and `#available` parts are read, and the launch arguments. The page calls it
            // before it opens a file.
            "system" => {
                let name = args.get("name").and_then(Json::as_str).unwrap_or_default();
                let words = args.get("arguments").and_then(Json::as_array).into_iter().flatten();
                let words = words.filter_map(Json::as_str).map(str::to_owned);
                swiftpeek_runtime::set_arguments(words.collect());
                let version = args.get("version").and_then(Json::as_str);
                if version.is_some_and(|version| !swiftpeek_runtime::set_version(version)) {
                    failed("Unknown version")
                } else if swiftpeek_runtime::set_system(name) {
                    json!({ "summary": name, "data": {}, "error": false })
                } else {
                    failed("Unknown system")
                }
            }
            // What a person chose on the phone. The next `set_environment` draws it.
            "settings" => settings(&args),
            "reload" => {
                let changed: Vec<PathBuf> = args
                    .get("paths")
                    .and_then(Json::as_array)
                    .map(|list| list.iter().filter_map(Json::as_str).map(PathBuf::from).collect())
                    .unwrap_or_default();
                host.engine
                    .reload_changed(&changed)
                    .first()
                    .map_or_else(|| json!({ "summary": "", "data": {}, "unaffected": true }), |(_, out)| outcome(out))
            }
            "voiceover" => json!({ "data": host.engine.accessibility_items().iter().map(|item| json!({
                "role": item.role,
                "speech": item.speech,
                "box": [item.rect.x, item.rect.y, item.rect.width, item.rect.height],
                "issues": item.issues,
            })).collect::<Vec<_>>() }),
            tool => match parse_request(tool, &args) {
                Ok(request) => outcome(&host.engine.execute(request)),
                Err(error) => failed(&format!("{error:?}")),
            },
        };
        answer["state"] = state(&host.engine);
        // The links that the app opened, for the page to follow.
        answer["opened"] = json!(host.engine.take_opened_urls());
        host.answer = answer.to_string().into_bytes();
        host.answer.len()
    })
}

/// Where the last answer is.
#[unsafe(no_mangle)]
pub extern "C" fn answer() -> *const u8 {
    with(|host| host.answer.as_ptr())
}

/// Draws the screen. Returns the width of the picture in pixels, or 0 without one.
#[unsafe(no_mangle)]
pub extern "C" fn draw(scale: f32) -> usize {
    with(|host| {
        let Some(list) = host.engine.view().list else { return 0 };
        let frame = swiftpeek_render::rasterize(&list, scale);
        let width = frame.width as usize;
        host.pixels = frame.rgba;
        width
    })
}

/// The picture: four bytes a pixel, rows from the top.
#[unsafe(no_mangle)]
pub extern "C" fn pixels() -> *const u8 {
    with(|host| host.pixels.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn pixels_len() -> usize {
    with(|host| host.pixels.len())
}
