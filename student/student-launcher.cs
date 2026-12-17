// Copyright 2026 科学城春蕾学校 · 信息科技李老师.
// SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
// SPDX-License-Identifier: Zlib
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Reflection;

[assembly: AssemblyTitle("Harness Classroom Student Launcher")]
[assembly: AssemblyCompany("科学城春蕾学校")]
[assembly: AssemblyProduct("Harness Classroom")]
[assembly: AssemblyCopyright("Copyright 2026 科学城春蕾学校 · 信息科技李老师")]

internal sealed class StudentLauncher : Form
{
    private readonly string _root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
    private readonly Label _status = new Label();
    private Process _harness;
    private bool _opened;
    private int _port;
    private string _harnessUrl;

    private StudentLauncher()
    {
        Text = "信息课游戏平台";
        ClientSize = new Size(430, 150);
        MinimumSize = new Size(430, 150);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        Font = new Font("Microsoft YaHei UI", 10F);

        var title = new Label { Text = "学生端正在启动", AutoSize = true, Font = new Font(Font, FontStyle.Bold), Location = new Point(26, 24) };
        _status.Text = "正在连接教师端服务……";
        _status.AutoSize = true;
        _status.Location = new Point(26, 61);
        var open = new Button { Text = "打开 Harness", AutoSize = true, Location = new Point(26, 105) };
        open.Click += delegate { OpenBrowser(_harnessUrl ?? "http://127.0.0.1:" + _port + "/"); };
        var exit = new Button { Text = "退出", AutoSize = true, Location = new Point(320, 105) };
        exit.Click += delegate { Close(); };
        Controls.AddRange(new Control[] { title, _status, open, exit });
        Load += delegate { StartHarness(); };
        FormClosing += OnClosing;
    }

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new StudentLauncher());
    }

    private void StartHarness()
    {
        var configPath = Path.Combine(_root, "classroom.json");
        if (!File.Exists(configPath))
        {
            _status.Text = "学生包缺少课堂配置，请向老师重新获取学生包。";
            _status.ForeColor = Color.Firebrick;
            return;
        }

        var config = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(configPath));
        var teacherUrl = Convert.ToString(config["teacherUrl"]);
        var direct = Convert.ToBoolean(config["direct"]);
        var apiKey = Convert.ToString(config["apiKey"]);
        if (direct && String.IsNullOrWhiteSpace(apiKey))
        {
            _status.Text = "学生包没有包含直连 Key，请老师重新生成学生包。";
            _status.ForeColor = Color.Firebrick;
            return;
        }
        Uri parsed;
        if (!Uri.TryCreate(teacherUrl, UriKind.Absolute, out parsed) || (parsed.Scheme != "http" && parsed.Scheme != "https"))
        {
            _status.Text = "教师端地址无效，请向老师重新获取学生包。";
            _status.ForeColor = Color.Firebrick;
            return;
        }

        var node = Path.Combine(_root, "node.exe");
        var script = Path.Combine(_root, "launch.mjs");
        _port = FindAvailablePort();
        _harnessUrl = "http://127.0.0.1:" + _port + "/";
        var start = new ProcessStartInfo
        {
            FileName = node,
            Arguments = "\"" + script + "\" --teacher-url \"" + teacherUrl.Replace("\"", "") + "\" --port " + _port + " --no-open",
            WorkingDirectory = _root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        start.EnvironmentVariables["CLASSROOM_TEACHER_URL"] = teacherUrl;
        start.EnvironmentVariables["CLASSROOM_API_KEY"] = direct ? apiKey : "";
        try
        {
            _harness = Process.Start(start);
            if (_harness == null) throw new InvalidOperationException("无法启动学生端。");
            _harness.OutputDataReceived += OnOutput;
            _harness.ErrorDataReceived += OnError;
            _harness.BeginOutputReadLine();
            _harness.BeginErrorReadLine();
            _status.Text = "Harness 正在启动，浏览器会自动打开……";
        }
        catch (Exception error)
        {
            _status.Text = error.Message;
            _status.ForeColor = Color.Firebrick;
        }
    }

    private void OnOutput(object sender, DataReceivedEventArgs args)
    {
        if (String.IsNullOrWhiteSpace(args.Data)) return;
        var marker = "dsh web: ";
        var index = args.Data.IndexOf(marker, StringComparison.OrdinalIgnoreCase);
        if (index < 0 || _opened) return;
        var url = args.Data.Substring(index + marker.Length).Trim();
        if (!url.StartsWith("http://", StringComparison.OrdinalIgnoreCase) && !url.StartsWith("https://", StringComparison.OrdinalIgnoreCase)) return;
        _opened = true;
        _harnessUrl = url;
        BeginInvoke(new Action(delegate { OpenBrowser(url); _status.Text = "Harness 已启动。右上角课堂控制可登录。"; }));
    }

    private void OnError(object sender, DataReceivedEventArgs args)
    {
        if (!String.IsNullOrWhiteSpace(args.Data) && args.Data.IndexOf("error", StringComparison.OrdinalIgnoreCase) >= 0)
            BeginInvoke(new Action(delegate { _status.Text = args.Data; _status.ForeColor = Color.Firebrick; }));
    }

    private static void OpenBrowser(string url)
    {
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }

    private static int FindAvailablePort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        try { return ((IPEndPoint)listener.LocalEndpoint).Port; }
        finally { listener.Stop(); }
    }

    private void OnClosing(object sender, FormClosingEventArgs args)
    {
        if (_harness == null || _harness.HasExited) return;
        try
        {
            var kill = Process.Start(new ProcessStartInfo("taskkill.exe", "/PID " + _harness.Id + " /T /F") { UseShellExecute = false, CreateNoWindow = true });
            if (kill != null) kill.WaitForExit(3000);
        }
        catch { }
    }
}
