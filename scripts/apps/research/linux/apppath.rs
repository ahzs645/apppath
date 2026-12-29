//! A host-side UIKit example using ios-runtime's Rust APIs. The sample
//! uses AppPath's records and PGMaps' image names. No Apple binaries run.
use coregraphics::{CGColor, CGFont, CGPoint, CGRect};
use std::fs;
use std::path::{Path, PathBuf};
use uikit::wave2::{SymbolConfig, containers};
use uikit::{DispatchArg, DispatchValue, UIKitRuntime, ViewId, WindowId};

const SYMBOLS: [&str; 4] = ["safari", "square.grid.2x2", "bookmark", "map"];
const TABS: [&str; 4] = ["Explore", "Maps", "Saved", "Field"];

fn rgb(color: u32) -> CGColor {
    CGColor::rgb(
        ((color >> 16) & 255) as f32 / 255.0,
        ((color >> 8) & 255) as f32 / 255.0,
        (color & 255) as f32 / 255.0,
    )
}
fn box_view(rt: &mut UIKitRuntime, root: ViewId, frame: CGRect, fill: u32, radius: f32) -> ViewId {
    let view = rt.create_view("UIView", frame).unwrap();
    let style = rt.view_mut(view).unwrap();
    style.layer.corner_radius = radius;
    style.background_color = Some(rgb(fill));
    rt.add_subview(root, view).unwrap();
    view
}
fn label(
    rt: &mut UIKitRuntime,
    root: ViewId,
    text: &str,
    x: f32,
    y: f32,
    size: f32,
    bold: bool,
    ink: u32,
) -> ViewId {
    let view = rt
        .create_label(CGRect::new(x, y, 374.0 - x, size + 16.0), text, size)
        .unwrap();
    let state = rt.labels.get_mut(&view).unwrap();
    state.font = CGFont::styled(
        ".SFUI-Regular",
        size,
        if bold { 0.4 } else { 0.0 },
        false,
        false,
        false,
    );
    state.text_color = rgb(ink);
    rt.add_subview(root, view).unwrap();
    view
}
fn set_title(rt: &mut UIKitRuntime, id: ViewId, title: &str) {
    rt.wave2_dispatch_value(
        "UIButton",
        "setTitle:forState:",
        id.0 as u64,
        &[DispatchArg::Text(title.into()), DispatchArg::Int(0)],
    )
    .unwrap();
    assert_eq!(rt.wave2.button_ext[&id].title, title);
}
fn button(
    rt: &mut UIKitRuntime,
    root: ViewId,
    frame: CGRect,
    text: &str,
    action: &str,
    primary: bool,
) -> ViewId {
    let view = rt.create_button(frame, text).unwrap();
    rt.setup_view_state(view, "UIButton");
    let fg = rt.register_color(rgb(if primary { 0xffffff } else { 0x004fa8 }));
    rt.wave2_dispatch_value(
        "UIButton",
        "setTitleColor:forState:",
        view.0 as u64,
        &[DispatchArg::Object(fg), DispatchArg::Int(0)],
    )
    .unwrap();
    set_title(rt, view, text);
    let style = rt.view_mut(view).unwrap();
    style.layer.corner_radius = 13.0;
    style.background_color = Some(rgb(if primary { 0x0967dc } else { 0xe8f1ff }));
    rt.add_subview(root, view).unwrap();
    rt.dispatch_value(
        "UIButton",
        "addTarget:action:forControlEvents:",
        view.0 as u64,
        &[
            DispatchArg::Object(201),
            DispatchArg::Text(action.to_string()),
            DispatchArg::Int(64),
        ],
    )
    .unwrap();
    view
}
fn image(rt: &mut UIKitRuntime, symbol: &str, art: Option<&Path>) -> u64 {
    if let Some(folder) = art {
        let data = fs::read(folder.join(format!("{symbol}.png"))).unwrap();
        let handle = rt.image_from_data(&data, 3.24).unwrap();
        rt.wave2.images.get_mut(&handle).unwrap().rendering_mode = 2;
        handle
    } else {
        let handle = rt.system_image(
            symbol,
            SymbolConfig {
                point_size: 24.0,
                ..Default::default()
            },
        );
        println!("SYMBOL {symbol} {}", handle.is_some());
        handle.unwrap_or(0)
    }
}
fn items(rt: &mut UIKitRuntime, bar: ViewId, art: Option<&Path>) -> Vec<u64> {
    let mut handles = Vec::new();
    for symbol in SYMBOLS {
        let regular = image(rt, symbol, art);
        let selected = image(rt, &format!("{symbol}.fill"), art);
        let id = rt.alloc_object("UITabBarItem").unwrap();
        rt.setup_aux_state(id, "UITabBarItem");
        rt.dispatch_value(
            "UITabBarItem",
            "initWithTitle:image:selectedImage:",
            id,
            &[
                DispatchArg::Text(String::new()),
                DispatchArg::Object(regular),
                DispatchArg::Object(selected),
            ],
        )
        .unwrap();
        handles.push(id);
    }
    rt.dispatch_value(
        "UITabBar",
        "setItems:",
        bar.0 as u64,
        &[DispatchArg::Objects(handles.clone())],
    )
    .unwrap();
    handles
}

fn frame(rt: &UIKitRuntime, window: WindowId, folder: &Path, key: &str) {
    let path = folder.join(format!("{key}.png"));
    rt.render_window_to_png(window, 804, 1748, &path).unwrap();
    assert!(fs::metadata(&path).unwrap().len() > 4500);
}
fn press(rt: &mut UIKitRuntime, root: ViewId, id: ViewId, x: f32, y: f32) -> String {
    assert_eq!(rt.hit_test(root, CGPoint::new(x, y)), Some(id));
    rt.touches_began(id).unwrap();
    rt.touches_ended(id).unwrap();
    rt.press_button(id).unwrap();
    let fired = rt.take_fired_actions();
    assert_eq!(fired.len(), 1);
    assert_eq!(fired[0].button, id);
    fired[0].action.clone()
}
fn main() {
    let folder = PathBuf::from(std::env::args().nth(1).unwrap());
    let art = PathBuf::from(std::env::args().nth(2).unwrap());
    fs::create_dir_all(&folder).unwrap();
    let mut rt = UIKitRuntime::new();
    let full = CGRect::new(0., 0., 402., 874.);
    let root = rt.create_view("UIView", full).unwrap();
    rt.view_mut(root).unwrap().background_color = Some(rgb(0xf2f3f8));
    let home = rt.create_controller("UIViewController");
    rt.controllers.get_mut(&home).unwrap().load_view(root);
    let window = rt.create_window();
    rt.make_key_and_visible(window, home).unwrap();
    let dark = 0x162036;
    let gray = 0x536076;
    label(&mut rt, root, "AppPath", 26., 36., 32., true, dark);
    label(
        &mut rt,
        root,
        "UIKit controls on Linux",
        27.,
        83.,
        16.,
        false,
        gray,
    );
    box_view(
        &mut rt,
        root,
        CGRect::new(20., 147., 362., 249.),
        0xffffff,
        23.,
    );
    label(
        &mut rt,
        root,
        "TCGer  /  Favorites Binder",
        40.,
        167.,
        17.,
        true,
        dark,
    );
    label(
        &mut rt,
        root,
        "Charizard ex  ·  Paldean Fates",
        40.,
        208.,
        17.,
        false,
        gray,
    );
    let count = label(
        &mut rt,
        root,
        "Copies: 1  ·  $42",
        40.,
        252.,
        23.,
        true,
        dark,
    );
    let minus = button(
        &mut rt,
        root,
        CGRect::new(40., 322., 152., 46.),
        "Remove",
        "minus:",
        false,
    );
    let plus = button(
        &mut rt,
        root,
        CGRect::new(207., 322., 152., 46.),
        "Add copy",
        "plus:",
        true,
    );
    box_view(
        &mut rt,
        root,
        CGRect::new(20., 415., 362., 237.),
        0xffffff,
        23.,
    );
    label(
        &mut rt,
        root,
        "PGMaps Field  /  Transit",
        40.,
        434.,
        17.,
        true,
        dark,
    );
    label(
        &mut rt,
        root,
        "N Nechako Rd at Arend Dr",
        40.,
        475.,
        17.,
        false,
        gray,
    );
    let stop = label(&mut rt, root, "Stop 180053", 40., 512., 22., true, dark);
    let save = button(
        &mut rt,
        root,
        CGRect::new(40., 577., 319., 46.),
        "Save stop",
        "save:",
        true,
    );
    rt.view_mut(save).unwrap().background_color = Some(rgb(0x00745e));
    label(
        &mut rt,
        root,
        "PGMaps  /  Selected tab",
        26.,
        689.,
        15.,
        true,
        gray,
    );
    let selected = label(&mut rt, root, TABS[0], 26., 722., 22., true, dark);
    let bar_box = CGRect::new(25., 795., 352., 52.);
    let bar = rt.create_tab_bar(bar_box, Vec::new()).unwrap();
    rt.setup_view_state(bar, "UITabBar");
    rt.add_subview(root, bar).unwrap();
    let mut copies = 1;
    let mut saved = false;
    for is_template in [false, true] {
        let handles = items(&mut rt, bar, if is_template { Some(&art) } else { None });
        let layout = containers::tab_bar_layout(&rt, bar, bar_box);
        assert_eq!(layout.len(), 4);
        for n in [0, 1, 2, 3, 0] {
            let x = [69., 157., 245., 333.][n];
            let point = CGPoint::new(x, 821.);
            assert_eq!(rt.hit_test(root, point), Some(bar));
            let (index, _) = layout
                .iter()
                .find(|(_, rect)| rect.contains(point))
                .unwrap();
            assert_eq!(*index, n);
            rt.dispatch_value(
                "UITabBar",
                "setSelectedItem:",
                bar.0 as u64,
                &[DispatchArg::Object(handles[*index])],
            )
            .unwrap();
            let item = rt
                .dispatch_value("UITabBar", "selectedItem", bar.0 as u64, &[])
                .unwrap();
            assert_eq!(item, DispatchValue::Object(handles[n]));
            assert_eq!(rt.tab_bars[&bar].selected_item, Some(n));
            rt.labels.get_mut(&selected).unwrap().text = TABS[n].to_string();
            let name = format!(
                "{}-{}",
                if is_template { "custom" } else { "original" },
                TABS[n].to_lowercase()
            );
            frame(&rt, window, &folder, &name);
            println!("TAB {name} x={x} selected={n}");
        }
    }
    for (id, x, y, key) in [
        (plus, 260., 340., "plus"),
        (save, 170., 600., "saved"),
        (minus, 144., 340., "minus"),
        (save, 170., 600., "reset"),
    ] {
        match press(&mut rt, root, id, x, y).as_str() {
            "plus:" => copies += 1,
            "minus:" => copies -= 1,
            "save:" => saved = !saved,
            other => panic!("Unexpected {other}"),
        }
        let price = copies * 42;
        rt.labels.get_mut(&count).unwrap().text = format!("Copies: {copies}  ·  {}{price}", '$');
        rt.labels.get_mut(&stop).unwrap().text = if saved {
            "Stop 180053 saved"
        } else {
            "Stop 180053"
        }
        .into();
        set_title(
            &mut rt,
            save,
            if saved { "Remove stop" } else { "Save stop" },
        );
        println!("STATE {key} {copies} {} {saved}", copies * 42);
        frame(&rt, window, &folder, key);
    }
    assert_eq!(copies, 1);
    assert!(!saved);
    let field = rt
        .create_text_field(CGRect::new(12., 18., 120., 44.), "Search")
        .unwrap();
    rt.text_fields.get_mut(&field).unwrap().set_text("direct");
    assert!(rt.text_fields[&field].delegate_events.is_empty());
    rt.become_first_responder(field).unwrap();
    rt.text_fields.get_mut(&field).unwrap().set_text("edited");
    rt.resign_first_responder(field).unwrap();
    assert_eq!(
        rt.text_fields[&field].delegate_events,
        vec!["didBeginEditing", "didChange:edited", "didEndEditing"]
    );
    let other = rt.create_controller("UIViewController");
    let content = rt.create_view("UIView", full).unwrap();
    rt.controllers.get_mut(&other).unwrap().load_view(content);
    let nav = rt.create_navigation_controller(home).unwrap();
    rt.push_view_controller(nav, other).unwrap();
    assert_eq!(rt.pop_view_controller(nav).unwrap(), Some(other));
    assert!(rt.pop_view_controller(nav).unwrap().is_none());
    println!("OK four Rust target actions, field editing, navigation and four tab handles");
}
