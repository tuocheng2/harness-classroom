// Copyright 2026 科学城春蕾学校 · 信息科技李老师.
// SPDX-FileCopyrightText: 2026 科学城春蕾学校 · 信息科技李老师
// SPDX-License-Identifier: Apache-2.0
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.Text;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyCompany("科学城春蕾学校")]
[assembly: AssemblyProduct("Harness Classroom Student Game")]
[assembly: AssemblyCopyright("Copyright 2026 科学城春蕾学校 · 信息科技李老师")]

internal sealed class ClassroomGame : Form
{
    private const string Payload = "__CLASSROOM_GAME__";
    private static readonly PointF[] CrystalLayout = new PointF[]
    {
        new PointF(-226, -36), new PointF(138, 108), new PointF(226, -54),
        new PointF(-14, -164), new PointF(230, 44), new PointF(-216, 102),
        new PointF(188, 143), new PointF(-96, -135), new PointF(231, -100),
        new PointF(20, 140)
    };

    private readonly HashSet<Keys> _keys = new HashSet<Keys>();
    private readonly Timer _timer = new Timer();
    private readonly Color _sceneColor;
    private readonly Color _islandColor;
    private readonly Color _crystalColor;
    private readonly int _crystalCount;
    private readonly float _speed;
    private readonly bool[] _collected = new bool[10];
    private float _x = 316;
    private float _y = 320;
    private float _jumpHeight;
    private float _verticalSpeed;
    private int _score;
    private bool _grounded = true;

    private ClassroomGame()
    {
        string[] data = new UTF8Encoding(false).GetString(Convert.FromBase64String(Payload)).Split('\n');
        Text = data[0];
        _sceneColor = ColorTranslator.FromHtml(data[1]);
        _islandColor = ColorTranslator.FromHtml(data[2]);
        _crystalColor = ColorTranslator.FromHtml(data[3]);
        _crystalCount = Int32.Parse(data[4], CultureInfo.InvariantCulture);
        _speed = Single.Parse(data[5], CultureInfo.InvariantCulture);

        ClientSize = new Size(1060, 740);
        MinimumSize = new Size(740, 560);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = _sceneColor;
        ForeColor = Color.FromArgb(45, 47, 42);
        Font = new Font("Segoe UI", 10F, FontStyle.Regular, GraphicsUnit.Point);
        DoubleBuffered = true;
        KeyPreview = true;
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer, true);
        KeyDown += HandleKeyDown;
        KeyUp += HandleKeyUp;
        Deactivate += delegate { _keys.Clear(); };

        _timer.Interval = 33;
        _timer.Tick += UpdateGame;
        _timer.Start();
    }

    private void HandleKeyDown(object sender, KeyEventArgs eventArgs)
    {
        _keys.Add(eventArgs.KeyCode);
        if (eventArgs.KeyCode == Keys.Space && _grounded)
        {
            _grounded = false;
            _verticalSpeed = -350F;
        }
        if (eventArgs.KeyCode == Keys.R)
        {
            ResetGame();
        }
    }

    private void HandleKeyUp(object sender, KeyEventArgs eventArgs)
    {
        _keys.Remove(eventArgs.KeyCode);
    }

    private void ResetGame()
    {
        _x = 316;
        _y = 320;
        _jumpHeight = 0;
        _verticalSpeed = 0;
        _grounded = true;
        _score = 0;
        Array.Clear(_collected, 0, _collected.Length);
        Invalidate();
    }

    private void UpdateGame(object sender, EventArgs eventArgs)
    {
        float step = _speed * 1.6F;
        if (_keys.Contains(Keys.D) || _keys.Contains(Keys.Right)) _x += step;
        if (_keys.Contains(Keys.A) || _keys.Contains(Keys.Left)) _x -= step;
        if (_keys.Contains(Keys.S) || _keys.Contains(Keys.Down)) _y += step;
        if (_keys.Contains(Keys.W) || _keys.Contains(Keys.Up)) _y -= step;

        float rx = (_x - 480F) / 348F;
        float ry = (_y - 300F) / 164F;
        float radius = (float)Math.Sqrt(rx * rx + ry * ry);
        if (radius > .94F)
        {
            _x = 480F + rx / radius * 348F * .94F;
            _y = 300F + ry / radius * 164F * .94F;
        }

        if (!_grounded)
        {
            _jumpHeight = Math.Max(0F, _jumpHeight - _verticalSpeed / 30F);
            _verticalSpeed += 920F / 30F;
            if (_jumpHeight == 0F) _grounded = true;
        }

        for (int index = 0; index < _crystalCount; index++)
        {
            if (_collected[index]) continue;
            float x = 480F + CrystalLayout[index].X - _x;
            float y = 300F + CrystalLayout[index].Y - _y;
            if (x * x + y * y < 31F * 31F)
            {
                _collected[index] = true;
                _score++;
            }
        }
        Invalidate();
    }

    protected override void OnPaint(PaintEventArgs eventArgs)
    {
        base.OnPaint(eventArgs);
        Graphics graphics = eventArgs.Graphics;
        graphics.SmoothingMode = SmoothingMode.AntiAlias;
        graphics.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;

        RectangleF canvas = new RectangleF(0, 0, ClientSize.Width, Math.Max(1, ClientSize.Height - 86));
        float scale = Math.Min(canvas.Width / 960F, canvas.Height / 600F);
        float offsetX = canvas.Left + (canvas.Width - 960F * scale) / 2F;
        float offsetY = canvas.Top + (canvas.Height - 600F * scale) / 2F;
        GraphicsState state = graphics.Save();
        graphics.TranslateTransform(offsetX, offsetY);
        graphics.ScaleTransform(scale, scale);
        using (SolidBrush background = new SolidBrush(_sceneColor)) graphics.FillRectangle(background, 0, 0, 960, 600);

        using (SolidBrush islandShadow = new SolidBrush(Color.FromArgb(24, 25, 22))) graphics.FillEllipse(islandShadow, 108, 134, 744, 376);
        using (SolidBrush island = new SolidBrush(_islandColor)) graphics.FillEllipse(island, 110, 112, 740, 372);
        using (Pen edge = new Pen(Color.FromArgb(110, 255, 255, 255), 2F)) graphics.DrawEllipse(edge, 112, 114, 736, 368);
        using (Pen path = new Pen(Color.FromArgb(185, 218, 201, 160), 22F)) graphics.DrawEllipse(path, 407, 256, 110, 88);

        for (int index = 0; index < _crystalCount; index++)
        {
            if (_collected[index]) continue;
            float cx = 480F + CrystalLayout[index].X;
            float cy = 300F + CrystalLayout[index].Y;
            PointF[] crystal = new PointF[] { new PointF(cx, cy - 17), new PointF(cx + 13, cy), new PointF(cx, cy + 17), new PointF(cx - 13, cy) };
            using (SolidBrush glow = new SolidBrush(Color.FromArgb(32, _crystalColor))) graphics.FillEllipse(glow, cx - 26, cy - 26, 52, 52);
            using (SolidBrush body = new SolidBrush(_crystalColor)) graphics.FillPolygon(body, crystal);
            using (Pen outline = new Pen(Color.FromArgb(150, 255, 255, 255), 1.5F)) graphics.DrawPolygon(outline, crystal);
            using (Pen shine = new Pen(Color.FromArgb(190, 255, 255, 255), 2F)) graphics.DrawLine(shine, cx, cy - 12, cx, cy + 11);
        }

        float playerY = _y - _jumpHeight;
        using (SolidBrush shadow = new SolidBrush(Color.FromArgb(48, 20, 20, 20))) graphics.FillEllipse(shadow, _x - 17, _y + 13, 34, 10);
        using (SolidBrush body = new SolidBrush(Color.FromArgb(242, 238, 228))) graphics.FillRoundedRectangle(body, _x - 10, playerY - 2, 20, 27, 7);
        using (SolidBrush face = new SolidBrush(Color.FromArgb(213, 187, 154))) graphics.FillEllipse(face, _x - 9, playerY - 21, 18, 18);
        using (SolidBrush hat = new SolidBrush(Color.FromArgb(191, 119, 64))) graphics.FillPolygon(hat, new PointF[] { new PointF(_x - 9, playerY - 14), new PointF(_x, playerY - 28), new PointF(_x + 9, playerY - 14) });

        graphics.Restore(state);
        using (SolidBrush label = new SolidBrush(Color.FromArgb(39, 41, 35))) graphics.DrawString(_score + " / " + _crystalCount + " 枚晶体", new Font(Font.FontFamily, 13F, FontStyle.Bold), label, 20F, ClientSize.Height - 66F);
        using (SolidBrush hint = new SolidBrush(Color.FromArgb(104, 106, 98))) graphics.DrawString("WASD / 方向键移动    空格跳跃    R 重新开始", new Font(Font.FontFamily, 9F), hint, 20F, ClientSize.Height - 38F);
        if (_score == _crystalCount)
        {
            using (SolidBrush complete = new SolidBrush(Color.FromArgb(65, 92, 63))) graphics.DrawString("本关完成", new Font(Font.FontFamily, 14F, FontStyle.Bold), complete, ClientSize.Width - 115F, ClientSize.Height - 61F);
        }
    }

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new ClassroomGame());
    }
}

internal static class DrawingExtensions
{
    public static void FillRoundedRectangle(this Graphics graphics, Brush brush, float x, float y, float width, float height, float radius)
    {
        using (GraphicsPath path = new GraphicsPath())
        {
            float diameter = radius * 2F;
            path.AddArc(x, y, diameter, diameter, 180, 90);
            path.AddArc(x + width - diameter, y, diameter, diameter, 270, 90);
            path.AddArc(x + width - diameter, y + height - diameter, diameter, diameter, 0, 90);
            path.AddArc(x, y + height - diameter, diameter, diameter, 90, 90);
            path.CloseFigure();
            graphics.FillPath(brush, path);
        }
    }
}
