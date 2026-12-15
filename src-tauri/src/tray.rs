// Today's Hebrew date in the taskbar's notification area (the tool "לוח שנה", reader/src/73-calendar.js):
// a small picture of the day of the month (okcore::hcal::icon), the full date, the portion and the day's
// festival as its tip; a click opens the calendar. The window turns it on and off and tells it the place
// (`cal_tray`); a thread of its own changes the picture at midnight, or at sunset when the user chose so.
use okcore::hcal;
use std::sync::{Condvar, Mutex};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

#[derive(Clone, Default, PartialEq)]
pub struct Cfg {
    pub on: bool,
    pub israel: bool,
    pub sunset: bool,
    pub place: Option<(f64, f64, f64)>,
}

#[derive(Default)]
pub struct Tray {
    cfg: Mutex<Cfg>,
    wake: Condvar,
    started: Mutex<bool>,
}

const ID: &str = "hebrew-date";

/// The Hebrew day shown now: the civil date of the computer, or the next day after sunset
fn today(cfg: &Cfg) -> (i64, Option<i64>) {
    let now = chrono::Local::now();
    let d = now.date_naive();
    use chrono::Datelike;
    let mut rd = hcal::fixed_from_greg(d.year() as i64, d.month() as i64, d.day() as i64);
    let mut next_sunset = None;
    if let (true, Some((lat, lon, elev))) = (cfg.sunset, cfg.place) {
        let p = hcal::zmanim::Place { lat, lon, elev };
        let utc_ms = now.timestamp_millis();
        let set = |rd: i64| -> Option<i64> {
            hcal::zmanim::times(rd, &p).into_iter().find(|x| x.0 == "shkia").and_then(|x| x.3).map(|m| ((rd - 719163) as f64 * 86400000.0 + m * 60000.0) as i64)
        };
        if let Some(s) = set(rd) {
            if utc_ms >= s {
                rd += 1;
                next_sunset = set(rd).map(|x| x - utc_ms);
            } else {
                next_sunset = Some(s - utc_ms);
            }
        }
    }
    (rd, next_sunset)
}

fn tip(rd: i64, israel: bool) -> String {
    let (y, m, d) = hcal::hebrew_from_fixed(rd);
    let mut s = format!("יום {}, {} {} {}", hcal::DAY_NAMES[hcal::dow(rd) as usize], hcal::day_label(d), hcal::month_name(y, m), hcal::year_label(y, true));
    let o = hcal::Opts { israel, ashkenaz: true, learn: vec![], events: vec![] };
    let mut yc = hcal::holidays::YearCache::default();
    for (t, k) in yc.items(rd, &o) {
        if k != "info" {
            s.push('\n');
            s.push_str(t.split(" – המולד").next().unwrap_or(&t));
        }
    }
    if let Some(p) = hcal::parasha::of_week(rd, israel) {
        s.push_str(&format!("\nפרשת {p}"));
    }
    s
}

fn open_calendar(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        let _ = w.eval("window.calOpen && window.calOpen()");
    }
}

fn picture(rd: i64) -> Option<tauri::image::Image<'static>> {
    let (_, _, d) = hcal::hebrew_from_fixed(rd);
    let size = 32;
    hcal::icon::day_icon(&hcal::day_label(d), size).map(|px| tauri::image::Image::new_owned(px, size as u32, size as u32))
}

fn show(app: &AppHandle, rd: i64, israel: bool) {
    let text = tip(rd, israel);
    if let Some(t) = app.tray_by_id(ID) {
        let _ = t.set_icon(picture(rd));
        let _ = t.set_tooltip(Some(&text));
        return;
    }
    let Some(img) = picture(rd) else { return };
    let open = MenuItem::with_id(app, "cal-open", "פתיחת לוח השנה", true, None::<&str>);
    let hide = MenuItem::with_id(app, "cal-hide", "הסתרת התאריך משורת המשימות", true, None::<&str>);
    let (Ok(open), Ok(hide)) = (open, hide) else { return };
    let Ok(menu) = Menu::with_items(app, &[&open, &hide]) else { return };
    let _ = TrayIconBuilder::with_id(ID)
        .icon(img)
        .tooltip(&text)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, ev| match ev.id().as_ref() {
            "cal-open" => open_calendar(app),
            "cal-hide" => {
                // the window keeps the setting; it then turns the picture off by itself
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.eval("window.calTrayOff && window.calTrayOff()");
                }
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, ev| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                open_calendar(tray.app_handle());
            }
        })
        .build(app);
}

/// The window's setting changed: {on, israel, sunset, lat?, lon?, elev?}
#[tauri::command]
pub fn cal_tray(app: AppHandle, state: tauri::State<'_, Tray>, args: serde_json::Value) {
    let f = |k: &str| args.get(k).and_then(|v| v.as_f64());
    let cfg = Cfg {
        on: args.get("on").and_then(|v| v.as_bool()).unwrap_or(false),
        israel: args.get("israel").and_then(|v| v.as_bool()).unwrap_or(true),
        sunset: args.get("sunset").and_then(|v| v.as_bool()).unwrap_or(false),
        place: match (f("lat"), f("lon")) {
            (Some(a), Some(b)) => Some((a, b, f("elev").unwrap_or(0.0))),
            _ => None,
        },
    };
    {
        let mut c = state.cfg.lock().unwrap();
        if *c == cfg {
            return;
        }
        *c = cfg.clone();
    }
    if !cfg.on {
        let _ = app.remove_tray_by_id(ID);
    }
    state.wake.notify_all();
    let mut started = state.started.lock().unwrap();
    if *started {
        return;
    }
    *started = true;
    let app2 = app.clone();
    // one thread, asleep almost always: it wakes when the day turns (and every few minutes, in case the computer slept)
    std::thread::spawn(move || {
        let st = app2.state::<Tray>();
        let mut shown: Option<(i64, Cfg)> = None;
        loop {
            let cfg = st.cfg.lock().unwrap().clone();
            let mut wait = Duration::from_secs(300);
            if cfg.on {
                let (rd, to_sunset) = today(&cfg);
                if shown.as_ref() != Some(&(rd, cfg.clone())) {
                    let a = app2.clone();
                    let israel = cfg.israel;
                    let _ = app2.run_on_main_thread(move || show(&a, rd, israel));
                    shown = Some((rd, cfg.clone()));
                }
                let now = chrono::Local::now();
                let midnight = (now.date_naive() + chrono::Days::new(1)).and_hms_opt(0, 0, 1).unwrap();
                let to_midnight = (midnight - now.naive_local()).num_milliseconds().max(1000) as u64;
                let mut ms = to_midnight;
                if let Some(s) = to_sunset {
                    ms = ms.min(s.max(1000) as u64 + 1000);
                }
                wait = wait.min(Duration::from_millis(ms));
            } else {
                shown = None;
            }
            let g = st.cfg.lock().unwrap();
            let _ = st.wake.wait_timeout(g, wait);
        }
    });
}
