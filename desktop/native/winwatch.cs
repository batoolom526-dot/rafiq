// winwatch.exe: tells Rafiq which window is in front and where it is, so she can react to the
// app you're using and stand on top of its window. It only prints to Rafiq (stdout); nothing is
// saved or sent anywhere. Exits by itself when Rafiq closes.
// Output, one line per change, tab separated:
//   process  title  left  top  right  bottom  maximized(0/1)  minimized(0/1)  fullscreen(0/1)
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class WinWatch
{
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }

    static string Clean(string s) { return (s ?? "").Replace('\t', ' ').Replace('\r', ' ').Replace('\n', ' '); }

    static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { } // per-monitor v2: real pixels
        Console.OutputEncoding = new UTF8Encoding(false);
        int parent = args.Length > 0 ? int.Parse(args[0]) : -1;
        string last = "";
        int tick = 0;
        while (true)
        {
            if (parent > 0 && tick++ % 10 == 0)
            {
                try { Process.GetProcessById(parent); } catch { return; } // Rafiq closed
            }
            try
            {
                IntPtr h = GetForegroundWindow();
                if (h != IntPtr.Zero)
                {
                    var sb = new StringBuilder(512);
                    GetWindowText(h, sb, sb.Capacity);
                    uint pid; GetWindowThreadProcessId(h, out pid);
                    string proc = "";
                    try { proc = Process.GetProcessById((int)pid).ProcessName; } catch { }
                    RECT r;
                    if (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0) GetWindowRect(h, out r); // 9 = visible frame bounds
                    var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
                    GetMonitorInfo(MonitorFromWindow(h, 2), ref mi);
                    bool full = r.L <= mi.rcMonitor.L && r.T <= mi.rcMonitor.T && r.R >= mi.rcMonitor.R && r.B >= mi.rcMonitor.B;
                    string line = Clean(proc) + "\t" + Clean(sb.ToString()) + "\t" + r.L + "\t" + r.T + "\t" + r.R + "\t" + r.B + "\t" +
                                  (IsZoomed(h) ? 1 : 0) + "\t" + (IsIconic(h) ? 1 : 0) + "\t" + (full ? 1 : 0);
                    if (line != last) { Console.WriteLine(line); Console.Out.Flush(); last = line; }
                }
            }
            catch { }
            Thread.Sleep(600);
        }
    }
}
