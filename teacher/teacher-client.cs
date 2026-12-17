// Copyright 2026 科学城春蕾学校 · 信息科技李老师.
// SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
// SPDX-License-Identifier: Zlib
﻿using System;
using System.Diagnostics;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("Harness Classroom Teacher")]
[assembly: AssemblyCompany("科学城春蕾学校")]
[assembly: AssemblyProduct("Harness Classroom")]
[assembly: AssemblyCopyright("Copyright 2026 科学城春蕾学校 · 信息科技李老师")]

internal sealed class TeacherClient : Form
{
    private readonly string _root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
    private readonly Label _status = new Label();
    private readonly Label _address = new Label();
    private readonly Label _package = new Label();
    private Process _server;
    private bool _ownsServer;
    private int _adminPort;
    private int _servicePort;
    private string _teacherUrl;
    private string _packagePath;
    private Timer _openTimer;
    private bool _building;

    private TeacherClient()
    {
        Text = "信息课游戏平台 · 教师端";
        ClientSize = new Size(560, 300);
        MinimumSize = new Size(560, 300);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        Font = new Font("Microsoft YaHei UI", 10F);

        var title = new Label { Text = "课堂教师端", AutoSize = true, Font = new Font(Font, FontStyle.Bold), Location = new Point(28, 24) };
        var hint = new Label { Text = "教师端会自动启动服务，并生成学生可直接打开的启动程序。", AutoSize = true, ForeColor = Color.DimGray, Location = new Point(28, 57) };
        _status.AutoSize = true;
        _status.Location = new Point(28, 98);
        _status.Text = "正在启动教师服务……";
        _address.AutoSize = true;
        _address.Location = new Point(28, 130);
        _package.AutoSize = true;
        _package.MaximumSize = new Size(500, 42);
        _package.Location = new Point(28, 160);

        var openConsole = new Button { Text = "打开教师控制台", AutoSize = true, Location = new Point(28, 220) };
        openConsole.Click += delegate { OpenUrl("http://127.0.0.1:" + _adminPort + "/"); };
        var regenerate = new Button { Text = "重新生成学生端", AutoSize = true, Location = new Point(170, 220) };
        regenerate.Click += delegate { GeneratePackageAsync(); };
        var openFolder = new Button { Text = "打开文件位置", AutoSize = true, Location = new Point(310, 220) };
        openFolder.Click += delegate { OpenPackageFolder(); };
        var exit = new Button { Text = "退出", AutoSize = true, Location = new Point(445, 220) };
        exit.Click += delegate { Close(); };
        var author = new Label { Text = "作者：科学城春蕾学校 · 信息科技李老师", AutoSize = true, ForeColor = Color.Gray, Font = new Font(Font.FontFamily, 8.5F), Location = new Point(28, 270) };

        Controls.AddRange(new Control[] { title, hint, _status, _address, _package, openConsole, regenerate, openFolder, exit, author });
        Load += delegate { StartServer(); GeneratePackageAsync(); StartAutoOpenTimer(); };
        FormClosing += OnFormClosing;
    }

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new TeacherClient());
    }

    private void StartServer()
    {
        var node = Path.Combine(_root, "teacher", "harness", "runtime", "node.exe");
        var entry = Path.Combine(_root, "teacher", "classroom-control", "index.js");
        if (!File.Exists(node) || !File.Exists(entry))
        {
            SetStatus("教师服务文件不完整，请重新解压课堂版。", Color.Firebrick);
            return;
        }

        _adminPort = FindAvailablePort();
        _servicePort = FindAvailablePort();
        while (_servicePort == _adminPort) _servicePort = FindAvailablePort();
        _teacherUrl = "http://" + FindLanAddress() + ":" + _servicePort;
        _address.Text = "学生端服务地址  " + _teacherUrl;

        try
        {
            var start = new ProcessStartInfo
            {
                FileName = node,
                Arguments = "teacher/classroom-control/index.js",
                WorkingDirectory = _root,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            start.EnvironmentVariables["CLASS_BIND"] = "0.0.0.0";
            start.EnvironmentVariables["CLASS_ADMIN_PORT"] = _adminPort.ToString();
            start.EnvironmentVariables["CLASS_PORT"] = _servicePort.ToString();
            start.EnvironmentVariables["CLASS_DATA"] = Path.Combine(_root, "teacher", "data");
            _server = Process.Start(start);
            _ownsServer = _server != null;
            if (_server != null)
            {
                _server.OutputDataReceived += OnServerOutput;
                _server.ErrorDataReceived += OnServerOutput;
                _server.BeginOutputReadLine();
                _server.BeginErrorReadLine();
                SetStatus("教师服务已启动，正在准备学生端……", Color.DarkGreen);
            }
        }
        catch (Exception error)
        {
            SetStatus("教师服务启动失败  " + error.Message, Color.Firebrick);
        }
    }

    private void StartAutoOpenTimer()
    {
        _openTimer = new Timer { Interval = 1600 };
        _openTimer.Tick += delegate
        {
            _openTimer.Stop();
            OpenUrl("http://127.0.0.1:" + _adminPort + "/");
        };
        _openTimer.Start();
    }

    private async void GeneratePackageAsync()
    {
        if (_building || String.IsNullOrEmpty(_teacherUrl)) return;
        _building = true;
        try
        {
            SetStatus("正在生成学生包，请稍候……", Color.DarkGoldenrod);
            _packagePath = await Task.Run(() => BuildPackage(_teacherUrl));
            _package.Text = "学生包已生成  " + Path.GetFileName(_packagePath);
            SetStatus("请分发学生包，解压后双击“启动.exe”。", Color.DarkGreen);
        }
        catch (Exception error)
        {
            var detail = error.GetBaseException().Message;
            SetStatus("学生端生成失败，请检查教师配置。", Color.Firebrick);
            if (detail.IndexOf("API Key", StringComparison.OrdinalIgnoreCase) >= 0)
                MessageBox.Show(this, detail, "直连模式需要共享 API Key");
            else
                MessageBox.Show(this, detail, "生成学生端失败");
        }
        finally { _building = false; }
    }

    private string BuildPackage(string teacherUrl)
    {
        StudentConfig classroom = ReadStudentConfig();
        classroom.teacherUrl = teacherUrl;
        if (classroom.direct && String.IsNullOrWhiteSpace(classroom.apiKey))
            throw new InvalidOperationException("直连模式已开启，但教师端还没有 API Key。请先在教师控制台保存 Key，再重新生成学生包。共用 Key 会随学生包分发，学生可以提取。");
        var source = Path.Combine(_root, "student");
        var modules = Path.Combine(source, "node_modules");
        var entry = Path.Combine(modules, "@deepseek-ai", "dsh", "lib", "bin.js");
        if (!File.Exists(entry)) throw new FileNotFoundException("缺少 Harness 文件 " + entry);
        var output = Path.Combine(_root, "学生端-课堂版.zip");
        var temp = output + "." + Guid.NewGuid().ToString("N") + ".part";
        var moduleView = Path.Combine(Path.GetTempPath(), "hcc-" + Guid.NewGuid().ToString("N").Substring(0, 12));
        var shortModulePath = Path.Combine(moduleView, "node_modules");
        try
        {
            Directory.CreateDirectory(moduleView);
            CreateDirectoryJunction(modules, shortModulePath);
            using (var zip = ZipFile.Open(temp, ZipArchiveMode.Create, Encoding.UTF8))
            {
                foreach (var name in new[] { "启动.exe", "node.exe", "launch.mjs", "plugin.mjs" })
                    AddFile(zip, Path.Combine(source, name), name);
                WriteText(zip, "teacher-url.txt", teacherUrl);
                var studentConfig = new Dictionary<string, object>
                {
                    { "direct", classroom.direct },
                    { "base", classroom.@base },
                    { "model", classroom.model },
                    { "teacherUrl", classroom.teacherUrl },
                    { "apiKey", classroom.apiKey },
                    { "author", "科学城春蕾学校 · 信息科技李老师" },
                };
                WriteText(zip, "classroom.json", new JavaScriptSerializer().Serialize(studentConfig));
                foreach (var notice in new[] { "NOTICE", "LICENSE", "AUTHORS.md" })
                {
                    var noticePath = Path.Combine(_root, notice);
                    if (File.Exists(noticePath)) AddFile(zip, noticePath, notice);
                }
                WriteText(zip, "使用说明.txt", classroom.direct
                    ? "完整解压后双击 启动.exe，进入 Harness 后输入姓名和课堂码。此学生包包含教师共享的 API Key。持有该包的人可以提取 Key，请只发给本班学生，并在服务商控制台监控或轮换 Key。"
                    : "完整解压后双击 启动.exe。浏览器打开后，输入课堂码和姓名。模型请求由教师机转发。");
                foreach (var file in Directory.EnumerateFiles(shortModulePath, "*", SearchOption.AllDirectories))
                {
                    var relative = "node_modules" + file.Substring(shortModulePath.Length).Replace(Path.DirectorySeparatorChar, '/');
                    AddFile(zip, file, relative);
                }
            }
            if (File.Exists(output))
            {
                try
                {
                    File.Replace(temp, output, null);
                    return output;
                }
                catch (IOException)
                {
                    var fallback = Path.Combine(_root, "学生端-课堂版-" + DateTime.Now.ToString("yyyyMMdd-HHmmss") + ".zip");
                    File.Move(temp, fallback);
                    return fallback;
                }
            }
            File.Move(temp, output);
            return output;
        }
        finally
        {
            if (Directory.Exists(shortModulePath)) Directory.Delete(shortModulePath, false);
            if (Directory.Exists(moduleView)) Directory.Delete(moduleView, false);
            if (File.Exists(temp)) File.Delete(temp);
        }
    }

    private static void WriteText(ZipArchive zip, string name, string content)
    {
        using (var writer = new StreamWriter(zip.CreateEntry(name).Open(), new UTF8Encoding(false)))
            writer.WriteLine(content);
    }

    private static void AddFile(ZipArchive zip, string source, string entryName)
    {
        var entry = zip.CreateEntry(entryName, CompressionLevel.Fastest);
        using (var input = new FileStream(ShortPath(source), FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var output = entry.Open())
            input.CopyTo(output);
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern uint GetShortPathName(string longPath, StringBuilder shortPath, uint bufferLength);

    private static string ShortPath(string path)
    {
        var full = Path.GetFullPath(path);
        var capacity = 512u;
        while (capacity <= 32768u)
        {
            var buffer = new StringBuilder((int)capacity);
            var length = GetShortPathName(full, buffer, capacity);
            if (length == 0) return full;
            if (length < capacity) return buffer.ToString();
            capacity *= 2;
        }
        return full;
    }

    private static void CreateDirectoryJunction(string targetPath, string junctionPath)
    {
        var command = Environment.GetEnvironmentVariable("ComSpec") ?? "cmd.exe";
        var start = new ProcessStartInfo
        {
            FileName = command,
            Arguments = "/d /c mklink /J \"" + junctionPath + "\" \"" + targetPath + "\"",
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        using (var process = Process.Start(start))
        {
            if (process == null) throw new InvalidOperationException("无法创建 Harness 依赖的临时目录链接。");
            var output = process.StandardOutput.ReadToEnd();
            var error = process.StandardError.ReadToEnd();
            process.WaitForExit();
            if (process.ExitCode != 0 || !Directory.Exists(junctionPath))
                throw new IOException("无法创建 Harness 依赖的临时目录链接。" + (error + output).Trim());
        }
    }

    private StudentConfig ReadStudentConfig()
    {
        using (var client = new System.Net.WebClient())
        {
            var adminUrl = "http://127.0.0.1:" + _adminPort;
            Exception lastError = null;
            for (var attempt = 0; attempt < 40; attempt++)
            {
                try
                {
                    var html = client.DownloadString(adminUrl + "/");
                    var match = Regex.Match(html, "const nonce='([A-Fa-f0-9]+)'");
                    if (!match.Success) throw new InvalidOperationException("教师服务页面缺少会话配置。");
                    client.Headers["X-Class-Admin"] = match.Groups[1].Value;
                    var json = client.DownloadString(adminUrl + "/student-config");
                    var result = new JavaScriptSerializer().Deserialize<StudentConfig>(json);
                    if (result == null) throw new InvalidOperationException("教师服务返回了空的学生配置。");
                    return result;
                }
                catch (Exception error)
                {
                    lastError = error;
                    System.Threading.Thread.Sleep(250);
                }
            }
            throw new InvalidOperationException("教师服务暂未就绪，请稍后重新生成学生端。", lastError);
        }
    }

    private sealed class StudentConfig
    {
        public bool direct { get; set; }
        public string @base { get; set; }
        public string model { get; set; }
        public string teacherUrl { get; set; }
        public string apiKey { get; set; }
    }

    private static string FindLanAddress()
    {
        string fallback = "127.0.0.1";
        foreach (var network in NetworkInterface.GetAllNetworkInterfaces())
        {
            if (network.OperationalStatus != OperationalStatus.Up) continue;
            foreach (var address in network.GetIPProperties().UnicastAddresses)
            {
                if (address.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                var value = address.Address.ToString();
                if (value.StartsWith("127.") || value.StartsWith("169.254.")) continue;
                if (value.StartsWith("192.168.") || value.StartsWith("10.") || value.StartsWith("172.")) return value;
                fallback = value;
            }
        }
        return fallback;
    }

    private static int FindAvailablePort()
    {
        var listener = new TcpListener(IPAddress.Any, 0);
        listener.Start();
        try { return ((IPEndPoint)listener.LocalEndpoint).Port; }
        finally { listener.Stop(); }
    }

    private void OpenPackageFolder()
    {
        if (String.IsNullOrEmpty(_packagePath) || !File.Exists(_packagePath)) return;
        Process.Start(new ProcessStartInfo("explorer.exe", "/select,\"" + _packagePath + "\"") { UseShellExecute = false, CreateNoWindow = true });
    }

    private static void OpenUrl(string url)
    {
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }

    private void SetStatus(string text, Color color)
    {
        if (InvokeRequired)
        {
            BeginInvoke(new Action(delegate { SetStatus(text, color); }));
            return;
        }
        _status.Text = text;
        _status.ForeColor = color;
    }

    private void OnServerOutput(object sender, DataReceivedEventArgs eventArgs)
    {
        if (!String.IsNullOrWhiteSpace(eventArgs.Data) && eventArgs.Data.IndexOf("error", StringComparison.OrdinalIgnoreCase) >= 0)
            SetStatus(eventArgs.Data, Color.Firebrick);
    }

    private void OnFormClosing(object sender, FormClosingEventArgs eventArgs)
    {
        if (_building) { eventArgs.Cancel = true; WindowState = FormWindowState.Minimized; return; }
        if (_openTimer != null) _openTimer.Stop();
        if (_ownsServer && _server != null && !_server.HasExited)
        {
            try
            {
                var kill = Process.Start(new ProcessStartInfo("taskkill.exe", "/PID " + _server.Id + " /T /F") { UseShellExecute = false, CreateNoWindow = true });
                if (kill != null) kill.WaitForExit(3000);
            }
            catch { }
        }
    }
}
