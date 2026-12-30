//! SwiftPeek's engine behind a few functions that a web page can call. Requests and
//! answers are JSON. The page keeps the files in a WASI file system.
use std::cell::RefCell;
use std::path::PathBuf;

use serde_json::{Value as Json, json};
use swiftpeek_engine::{Engine, Input};
use swiftpeek_layout::Point;
use swiftpeek_protocol::{Outcome, parse_request};

struct Host {
    engine: Engine,
    answer: Vec<u8>,
    pixels: Vec<u8>,
}

thread_local! {
    static HOST: RefCell<Option<Host>> = const { RefCell::new(None) };
}

fn with<R>(f: impl FnOnce(&mut Host) -> R) -> R {
    HOST.with(|host| {
        f(host.borrow_mut().get_or_insert_with(|| Host {
            engine: Engine::new(PathBuf::from("/project")),
            answer: Vec::new(),
            pixels: Vec::new(),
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
        "text" => Input::Text(args.get("text").and_then(Json::as_str).unwrap_or_default().to_owned()),
        _ => return failed("Unknown input"),
    };
    outcome(&engine.input(input))
}

/// Room for a request of `len` bytes, which `call` takes back.
#[unsafe(no_mangle)]
pub extern "C" fn reserve(len: usize) -> *mut u8 {
    let mut bytes = std::mem::ManuallyDrop::new(vec![0_u8; len].into_boxed_slice());
    bytes.as_mut_ptr()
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
