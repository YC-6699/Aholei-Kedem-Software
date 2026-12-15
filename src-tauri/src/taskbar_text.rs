// The Hebrew date as TEXT beside the taskbar's clock (the owner's choice, Dec 2026: the icon, the text, or both — the
// setting `S.cal.trayStyle`). Drawn by Windows itself, with no web view: a small layered window, always on top,
// that never takes the focus and is not in the taskbar or in Alt+Tab, two lines in the system's font and in the
// colour of the taskbar's theme (light or dark), smoothed by its own alpha so it sits on the taskbar's colour or
// picture. A timer every 1.5 s keeps it beside the clock (the taskbar moved, the screen or its scale changed, the
// theme changed) and hides it while the taskbar is hidden or a program fills the whole screen (a video, a
// presentation). A left click opens the calendar, a right click its menu.
// Everything here runs on the helper's main thread, whose message loop (Tauri's) serves this window too.
#![cfg(windows)]

use std::cell::RefCell;
use std::ptr::null_mut;
use std::sync::OnceLock;
use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::Graphics::Gdi::*;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows_sys::Win32::UI::HiDpi::GetDpiForWindow;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

/// Where: inside the taskbar beside the notification area, or just above the clock
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Pos {
    Bar,
    Above,
}

/// What a click asks for: open the calendar, or hide the date
pub enum Act {
    Open,
    Hide,
}

static ON_ACT: OnceLock<Box<dyn Fn(Act) + Send + Sync>> = OnceLock::new();

/// The helper says once what its clicks do
pub fn on_act(f: impl Fn(Act) + Send + Sync + 'static) {
    let _ = ON_ACT.set(Box::new(f));
}

/// (x, y, w, h, dpi, dark, lines, pos)
type Drawn = (i32, i32, i32, i32, u32, bool, [String; 2], Pos);

struct State {
    hwnd: HWND,
    lines: [String; 2],
    pos: Pos,
    /// what the window was last drawn for: (x, y, w, h, dpi, dark, lines, pos); drawn again only when it changes
    drawn: Option<Drawn>,
    hidden: bool,
    /// told when another window comes to the front (the taskbar clicked, a program going full screen)
    hook: HWINEVENTHOOK,
}

thread_local! {
    static ST: RefCell<Option<State>> = const { RefCell::new(None) };
}

const TIMER: usize = 1;
/// a moment after another window came to the front, when Windows has finished putting it there
const TIMER_SOON: usize = 2;
const CMD_OPEN: usize = 1;
const CMD_HIDE: usize = 2;

fn w(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Show (or change) the text: two lines
pub fn show(lines: [String; 2], pos: Pos) {
    let exists = ST.with(|s| s.borrow().is_some());
    if !exists {
        let Some(hwnd) = create() else { return };
        let hook = unsafe { SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, null_mut(), Some(front), 0, 0, WINEVENT_OUTOFCONTEXT) };
        ST.with(|s| *s.borrow_mut() = Some(State { hwnd, lines, pos, drawn: None, hidden: true, hook }));
        unsafe {
            SetTimer(hwnd, TIMER, 1500, None);
        }
    } else {
        ST.with(|s| {
            if let Some(st) = s.borrow_mut().as_mut() {
                st.lines = lines;
                st.pos = pos;
            }
        });
    }
    refresh();
}

/// Take the text away
pub fn hide() {
    let st = ST.with(|s| s.borrow_mut().take());
    if let Some(st) = st {
        unsafe {
            if !st.hook.is_null() {
                UnhookWinEvent(st.hook);
            }
            KillTimer(st.hwnd, TIMER);
            KillTimer(st.hwnd, TIMER_SOON);
            DestroyWindow(st.hwnd);
        }
    }
}

fn create() -> Option<HWND> {
    unsafe {
        let inst = GetModuleHandleW(null_mut());
        let class = w("EshkolotHebrewDateText");
        let wc = WNDCLASSW {
            style: 0,
            lpfnWndProc: Some(proc_),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: inst,
            hIcon: null_mut(),
            hCursor: LoadCursorW(null_mut(), IDC_ARROW),
            hbrBackground: null_mut(),
            lpszMenuName: null_mut(),
            lpszClassName: class.as_ptr(),
        };
        RegisterClassW(&wc); // a second registration fails harmlessly
        let title = w("התאריך העברי");
        let h = CreateWindowExW(
            WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_TOPMOST | WS_EX_NOACTIVATE,
            class.as_ptr(),
            title.as_ptr(),
            WS_POPUP,
            0,
            0,
            1,
            1,
            null_mut(),
            null_mut(),
            inst,
            null_mut(),
        );
        if h.is_null() {
            None
        } else {
            Some(h)
        }
    }
}

fn rect(h: HWND) -> Option<RECT> {
    let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
    if h.is_null() || unsafe { GetWindowRect(h, &mut r) } == 0 {
        None
    } else {
        Some(r)
    }
}

/// The taskbar's theme: true = dark (white letters)
fn dark_taskbar() -> bool {
    use winreg::enums::HKEY_CURRENT_USER;
    winreg::RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")
        .and_then(|k| k.get_value::<u32, _>("SystemUsesLightTheme"))
        .map(|v| v == 0)
        .unwrap_or(true)
}

/// A program fills the whole screen of the taskbar (a video, a presentation): the text steps aside, as the taskbar does
fn fullscreen_app(taskbar: HWND) -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.is_null() || fg == taskbar {
            return false;
        }
        let mut cls = [0u16; 64];
        let n = GetClassNameW(fg, cls.as_mut_ptr(), cls.len() as i32);
        let name = String::from_utf16_lossy(&cls[..n.max(0) as usize]);
        // the desktop itself is not a program
        if name == "Progman" || name == "WorkerW" || name == "Shell_TrayWnd" {
            return false;
        }
        let Some(r) = rect(fg) else { return false };
        let mon = MonitorFromWindow(taskbar, MONITOR_DEFAULTTOPRIMARY);
        let mut mi: MONITORINFO = std::mem::zeroed();
        mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(mon, &mut mi) == 0 {
            return false;
        }
        let m = mi.rcMonitor;
        r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom
    }
}

/// Where and how large: measured with the font at the taskbar's scale
fn refresh() {
    let Some((hwnd, lines, pos, drawn, hidden)) = ST.with(|s| s.borrow().as_ref().map(|st| (st.hwnd, st.lines.clone(), st.pos, st.drawn.clone(), st.hidden))) else { return };
    unsafe {
        let tray_cls = w("Shell_TrayWnd");
        let bar = FindWindowW(tray_cls.as_ptr(), null_mut());
        let Some(t) = rect(bar) else {
            set_hidden(hwnd, true, hidden);
            return;
        };
        let notify_cls = w("TrayNotifyWnd");
        let notify = FindWindowExW(bar, null_mut(), notify_cls.as_ptr(), null_mut());
        let n = rect(notify).unwrap_or(RECT { left: t.right - 1, top: t.top, right: t.right, bottom: t.bottom });
        // the taskbar is hidden (auto-hide) when almost all of it is off its screen
        let mon = MonitorFromWindow(bar, MONITOR_DEFAULTTOPRIMARY);
        let mut mi: MONITORINFO = std::mem::zeroed();
        mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        GetMonitorInfoW(mon, &mut mi);
        let m = mi.rcMonitor;
        let vis_h = t.bottom.min(m.bottom) - t.top.max(m.top);
        let vis_w = t.right.min(m.right) - t.left.max(m.left);
        if vis_h < 8 || vis_w < 8 || fullscreen_app(bar) {
            set_hidden(hwnd, true, hidden);
            return;
        }
        let dpi = GetDpiForWindow(bar).max(96);
        let dark = dark_taskbar();
        let horizontal = (t.right - t.left) > (t.bottom - t.top);
        // measure the two lines
        let (tw, th) = measure(&lines, dpi);
        let pad = (6 * dpi / 96) as i32;
        let gap = (4 * dpi / 96) as i32;
        let (mut wdt, mut hgt) = (tw + 2 * pad, th + pad);
        let notify_right = (n.left + n.right) / 2 > (t.left + t.right) / 2;
        let (x, y);
        if horizontal && pos == Pos::Bar {
            hgt = t.bottom - t.top;
            x = if notify_right { n.left - wdt - gap } else { n.right + gap };
            y = t.top;
        } else if horizontal {
            // above the clock (below it, for a taskbar at the top of the screen)
            x = if notify_right { n.right - wdt } else { n.left };
            y = if t.top > (m.top + m.bottom) / 2 { t.top - hgt - gap } else { t.bottom + gap };
        } else {
            // a taskbar on the side: the text over the notification area, as wide as the taskbar
            wdt = wdt.min(t.right - t.left);
            x = t.left;
            y = n.top - hgt - gap;
        }
        let key = (x, y, wdt, hgt, dpi, dark, lines.clone(), pos);
        if drawn.as_ref() != Some(&key) && paint(hwnd, x, y, wdt, hgt, dpi, dark, &lines) {
            ST.with(|s| {
                if let Some(st) = s.borrow_mut().as_mut() {
                    st.drawn = Some(key);
                }
            });
        }
        set_hidden(hwnd, false, hidden);
        // the taskbar is always on top too: keep in front of it
        SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
    }
}

fn set_hidden(hwnd: HWND, hide: bool, was: bool) {
    if hide == was {
        return;
    }
    unsafe {
        ShowWindow(hwnd, if hide { SW_HIDE } else { SW_SHOWNOACTIVATE });
    }
    ST.with(|s| {
        if let Some(st) = s.borrow_mut().as_mut() {
            st.hidden = hide;
        }
    });
}

fn font(dpi: u32, bold: bool) -> HFONT {
    // the size of the taskbar's clock: 9 points at the taskbar's scale
    let h = -((9 * dpi as i32 + 36) / 72);
    let face = w("Segoe UI");
    unsafe {
        CreateFontW(
            h,
            0,
            0,
            0,
            if bold { FW_SEMIBOLD as i32 } else { FW_NORMAL as i32 },
            0,
            0,
            0,
            DEFAULT_CHARSET as u32,
            OUT_TT_PRECIS as u32,
            CLIP_DEFAULT_PRECIS as u32,
            ANTIALIASED_QUALITY as u32,
            (DEFAULT_PITCH | FF_SWISS) as u32,
            face.as_ptr(),
        )
    }
}

const FMT: u32 = DT_SINGLELINE | DT_NOPREFIX | DT_RTLREADING;

/// The width and height of the two lines together
fn measure(lines: &[String; 2], dpi: u32) -> (i32, i32) {
    unsafe {
        let dc = CreateCompatibleDC(null_mut());
        let mut wmax = 0;
        let mut hsum = 0;
        for (i, l) in lines.iter().enumerate() {
            let f = font(dpi, i == 1);
            let old = SelectObject(dc, f as HGDIOBJ);
            let t: Vec<u16> = l.encode_utf16().collect();
            let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            DrawTextW(dc, t.as_ptr(), t.len() as i32, &mut r, FMT | DT_CALCRECT);
            wmax = wmax.max(r.right - r.left);
            hsum += r.bottom - r.top;
            SelectObject(dc, old);
            DeleteObject(f as HGDIOBJ);
        }
        DeleteDC(dc);
        (wmax, hsum)
    }
}

/// Draw the lines into the window: white letters on black give each pixel's cover, which becomes the alpha of the
/// theme's colour (grey smoothing, which keeps its edges right on any background)
#[allow(clippy::too_many_arguments)]
fn paint(hwnd: HWND, x: i32, y: i32, wdt: i32, hgt: i32, dpi: u32, dark: bool, lines: &[String; 2]) -> bool {
    if wdt <= 0 || hgt <= 0 {
        return false;
    }
    unsafe {
        let screen = GetDC(null_mut());
        let dc = CreateCompatibleDC(screen);
        let mut bi: BITMAPINFO = std::mem::zeroed();
        bi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
        bi.bmiHeader.biWidth = wdt;
        bi.bmiHeader.biHeight = -hgt; // top-down
        bi.bmiHeader.biPlanes = 1;
        bi.bmiHeader.biBitCount = 32;
        bi.bmiHeader.biCompression = BI_RGB;
        let mut bits: *mut core::ffi::c_void = null_mut();
        let bmp = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if bmp.is_null() || bits.is_null() {
            DeleteDC(dc);
            ReleaseDC(null_mut(), screen);
            return false;
        }
        let oldb = SelectObject(dc, bmp as HGDIOBJ);
        SetBkMode(dc, TRANSPARENT as i32);
        SetTextColor(dc, 0x00FF_FFFF);
        let (_, th) = measure(lines, dpi);
        let mut top = (hgt - th) / 2;
        for (i, l) in lines.iter().enumerate() {
            let f = font(dpi, i == 1);
            let old = SelectObject(dc, f as HGDIOBJ);
            let t: Vec<u16> = l.encode_utf16().collect();
            let mut m = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            DrawTextW(dc, t.as_ptr(), t.len() as i32, &mut m, FMT | DT_CALCRECT);
            let lh = m.bottom - m.top;
            let mut r = RECT { left: 0, top, right: wdt, bottom: top + lh };
            DrawTextW(dc, t.as_ptr(), t.len() as i32, &mut r, FMT | DT_CENTER);
            top += lh;
            SelectObject(dc, old);
            DeleteObject(f as HGDIOBJ);
        }
        GdiFlush();
        // white letters on black → the cover of each pixel → the letters' colour with that alpha (premultiplied);
        // the rest alpha 1, so a click anywhere on the text's box reaches the window
        let (cr, cg, cb) = if dark { (255u32, 255u32, 255u32) } else { (28u32, 28u32, 28u32) };
        let px = std::slice::from_raw_parts_mut(bits as *mut u32, (wdt * hgt) as usize);
        for p in px.iter_mut() {
            let cov = ((*p >> 8) & 0xFF).max((*p >> 16) & 0xFF).max(*p & 0xFF);
            let a = cov.max(1);
            *p = (a << 24) | ((cr * cov / 255) << 16) | ((cg * cov / 255) << 8) | (cb * cov / 255);
        }
        let dst = POINT { x, y };
        let size = SIZE { cx: wdt, cy: hgt };
        let src = POINT { x: 0, y: 0 };
        let blend = BLENDFUNCTION { BlendOp: AC_SRC_OVER as u8, BlendFlags: 0, SourceConstantAlpha: 255, AlphaFormat: AC_SRC_ALPHA as u8 };
        let ok = UpdateLayeredWindow(hwnd, screen, &dst, &size, dc, &src, 0, &blend, ULW_ALPHA) != 0;
        SelectObject(dc, oldb);
        DeleteObject(bmp as HGDIOBJ);
        DeleteDC(dc);
        ReleaseDC(null_mut(), screen);
        ok
    }
}

/// Another window came to the front: when it is the taskbar (clicked), it now covers the text, and a program may have
/// gone full screen; so look again in a moment instead of at the next tick
unsafe extern "system" fn front(_h: HWINEVENTHOOK, _ev: u32, _w: HWND, _obj: i32, _child: i32, _thread: u32, _time: u32) {
    if let Some(hwnd) = ST.with(|s| s.borrow().as_ref().map(|st| st.hwnd)) {
        SetTimer(hwnd, TIMER_SOON, 120, None);
    }
}

fn act(a: Act) {
    if let Some(f) = ON_ACT.get() {
        f(a);
    }
}

unsafe extern "system" fn proc_(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    match msg {
        WM_TIMER if wp == TIMER || wp == TIMER_SOON => {
            if wp == TIMER_SOON {
                KillTimer(hwnd, TIMER_SOON);
            }
            refresh();
            0
        }
        // never take the focus from the program the user works in
        WM_MOUSEACTIVATE => MA_NOACTIVATE as LRESULT,
        WM_LBUTTONUP => {
            act(Act::Open);
            0
        }
        WM_RBUTTONUP => {
            let menu = CreatePopupMenu();
            let open = w("פתיחת לוח השנה");
            let hide = w("הסתרת התאריך משורת המשימות");
            AppendMenuW(menu, MF_STRING, CMD_OPEN, open.as_ptr());
            AppendMenuW(menu, MF_STRING, CMD_HIDE, hide.as_ptr());
            let mut pt = POINT { x: 0, y: 0 };
            GetCursorPos(&mut pt);
            // the menu closes when the user clicks elsewhere only if its window is in front
            SetForegroundWindow(hwnd);
            let cmd = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_LAYOUTRTL, pt.x, pt.y, 0, hwnd, null_mut());
            PostMessageW(hwnd, WM_NULL, 0, 0);
            DestroyMenu(menu);
            match cmd as usize {
                CMD_OPEN => act(Act::Open),
                CMD_HIDE => act(Act::Hide),
                _ => {}
            }
            0
        }
        // Windows changed its theme, its scale or the screens: drawn again at once
        WM_SETTINGCHANGE | WM_DISPLAYCHANGE | WM_DPICHANGED => {
            ST.with(|s| {
                if let Some(st) = s.borrow_mut().as_mut() {
                    st.drawn = None;
                }
            });
            refresh();
            0
        }
        _ => DefWindowProcW(hwnd, msg, wp, lp),
    }
}
