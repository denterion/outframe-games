using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;

public class Activity {
    public bool favorite;
    public long last, seconds;
}

partial class Launcher {
    readonly Dictionary<Game,Activity> history = new Dictionary<Game,Activity>();
    readonly Dictionary<Game,Stopwatch> running = new Dictionary<Game,Stopwatch>();
    readonly DispatcherTimer timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(30) };
    readonly TextBox search = new TextBox { Background = Brushes.Transparent, Foreground = Brushes.White,
        BorderThickness = new Thickness(0), FontSize = 14, Width = 165, VerticalContentAlignment = VerticalAlignment.Center };
    readonly TextBlock meter = Label("",12);
    readonly ProgressBar bar = new ProgressBar { Height = 4, Foreground = Paint(Mint), Background = Paint(PanelColor), BorderThickness = new Thickness(0) };
    Game featured;
    string query = "";
    bool compact;

    static string Profile(Game g) {
        return Path.Combine(Catalog.Root, g.id, "activity.json");
    }

    void InitLibrary() {
        foreach (var g in games) {
            history[g] = new Activity();
            if (!File.Exists(Profile(g))) continue;
            try {
                history[g] = new JavaScriptSerializer().Deserialize<Activity>(File.ReadAllText(Profile(g))) ?? new Activity();
            } catch (Exception e) { Error(e); }
        }
        featured = games.OrderByDescending(g => history[g].last).ThenByDescending(g => g.slug == "arthas").First();
        timer.Tick += delegate { Record(); };
        Closed += delegate { timer.Stop(); Record(); };
        search.TextChanged += delegate {
            query = search.Text.Trim();
            Draw();
            scroll.ScrollToTop();
        };
        search.KeyDown += (s,e) => { if (e.Key == System.Windows.Input.Key.Escape) search.Clear(); };
        System.Windows.Automation.AutomationProperties.SetName(search,"Поиск по названию или жанру");
        SizeChanged += delegate {
            bool small = ActualWidth < 990;
            if (small != compact) { compact = small; Draw(); }
        };
    }

    void Save(Game g) {
        try {
            var path = Profile(g);
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            File.WriteAllText(path, new JavaScriptSerializer().Serialize(history[g]));
        } catch (Exception e) { timer.Stop(); Error(e); }
    }

    void Record() {
        foreach (var pair in running.ToArray()) {
            history[pair.Key].seconds += (long)pair.Value.Elapsed.TotalSeconds;
            pair.Value.Restart();
            Save(pair.Key);
        }
    }

    async void Play(Game g) {
        if (running.ContainsKey(g)) return;
        try {
            using (var process = Process.Start(new ProcessStartInfo(g.PathToGame) {
                WorkingDirectory = Path.GetDirectoryName(g.PathToGame), UseShellExecute = true })) {
                if (process == null) return;
                running[g] = Stopwatch.StartNew();
                featured = g;
                history[g].last = DateTime.Now.Ticks;
                Save(g);
                timer.Start();
                Draw();
                await System.Threading.Tasks.Task.Run(() => process.WaitForExit());
            }
        } catch (Exception e) { Error(e); }
        finally {
            Record();
            running.Remove(g);
            if (running.Count == 0) timer.Stop();
            Draw();
        }
    }

    string TimePlayed(Game g) {
        long seconds = history[g].seconds + (running.ContainsKey(g) ? (long)running[g].Elapsed.TotalSeconds : 0);
        return seconds < 60 ? seconds + " сек" : (seconds >= 3600 ? seconds / 3600 + " ч " : "") + seconds / 60 % 60 + " мин";
    }

    static TextBlock Glyph(string code, string color = Muted, int size = 17) {
        var icon = Label(code,size,color);
        icon.FontFamily = new FontFamily("Segoe MDL2 Assets");
        icon.VerticalAlignment = VerticalAlignment.Center;
        icon.Margin = new Thickness(0);
        return icon;
    }

    static Button IconButton(string glyph, string title, Action action, bool active = false) {
        var b = Btn(Glyph(glyph,active ? Mint : "White"),action);
        b.Padding = new Thickness(10);
        b.VerticalAlignment = VerticalAlignment.Center;
        b.ToolTip = title;
        System.Windows.Automation.AutomationProperties.SetName(b,title);
        return b;
    }

    Button Heart(Game g) {
        bool on = history[g].favorite;
        return IconButton(on ? "\uEB52" : "\uEB51", on ? "Убрать из избранного" : "В избранное", () => {
            history[g].favorite = !on;
            Save(g);
            Draw();
        },on);
    }

    static Border Cover(Game g, double w, int h, string path = null) {
        return new Border { Width = w, Height = h, CornerRadius = new CornerRadius(6),
            Background = new ImageBrush(Art(path ?? g.image).Source) { Stretch = Stretch.UniformToFill } };
    }

    void Sidebar() {
        var brand = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(12,6,0,26) };
        var mark = Art("mark.png");
        mark.Width = mark.Height = 36;
        mark.Margin = new Thickness(0,0,9,0);
        brand.Children.Add(mark);
        var logo = Label("OUTFRAME",17,"White",true);
        logo.FontFamily = Display;
        logo.VerticalAlignment = VerticalAlignment.Center;
        brand.Children.Add(logo);
        rail.Children.Add(brand);
        string[] titles = {"Главная","Библиотека","Избранное","Обновления","Загрузки"};
        string[] icons = {"\uE80F","\uE8F1","\uEB51","\uEA8F","\uE896"};
        for (int i = 0; i < titles.Length; i++) {
            var title = titles[i];
            int count = i == 1 ? games.Count(g => g.Ready) : i == 2 ? history.Values.Count(a => a.favorite)
                : i == 3 ? games.Count(g => g.Update) : i == 4 && loading != null ? 1 : 0;
            Nav(title,selected == null && title == tab,() => Open(title),icons[i],null,count);
        }
        var heading = Label("Быстрый доступ",13,Muted,true);
        heading.Margin = new Thickness(12,24,0,9);
        rail.Children.Add(heading);
        foreach (var g in games.OrderByDescending(x => history[x].last))
            Nav(g.name,g == selected,() => Open("Главная",g),null,g,0);
    }

    void Nav(string title, bool active, Action action, string glyph, Game game, int count) {
        var row = new DockPanel();
        var color = active ? "#CFBEFF" : "#D0D5E3";
        FrameworkElement icon = game == null ? (FrameworkElement)Glyph(glyph,color) : Cover(game,30,30);
        icon.Margin = new Thickness(0,0,12,0);
        row.Children.Add(icon);
        if (count > 0) {
            var number = Label(count.ToString(),13,Mint,true);
            DockPanel.SetDock(number,Dock.Right);
            row.Children.Add(number);
        }
        var text = Label(title,game == null ? 14 : 13,color,active);
        text.VerticalAlignment = VerticalAlignment.Center;
        row.Children.Add(text);
        var b = Btn(row,action);
        b.HorizontalContentAlignment = HorizontalAlignment.Stretch;
        b.Padding = new Thickness(12,game == null ? 5 : 3,10,game == null ? 5 : 3);
        b.Background = Paint(active ? "#302949" : "Transparent");
        System.Windows.Automation.AutomationProperties.SetName(b,title);
        rail.Children.Add(b);
    }

    void Shelf(Game[] list) {
        var grid = new System.Windows.Controls.Primitives.UniformGrid {
            Columns = compact ? 1 : 2, Margin = new Thickness(24,0,14,16) };
        foreach (var g in list) {
            var tile = new Grid();
            var cover = Cover(g,double.NaN,188,g.slug == "pulse-shift" ? "pulse-cover.jpg" : g.image);
            cover.CornerRadius = new CornerRadius(15);
            var focus = new ScaleTransform(1,1,.5,.5);
            cover.Background.RelativeTransform = focus;
            tile.MouseEnter += delegate {
                Tween(focus,ScaleTransform.ScaleXProperty,focus.ScaleX,1.08,420);
                Tween(focus,ScaleTransform.ScaleYProperty,focus.ScaleY,1.08,420);
            };
            tile.MouseLeave += delegate {
                Tween(focus,ScaleTransform.ScaleXProperty,focus.ScaleX,1,320);
                Tween(focus,ScaleTransform.ScaleYProperty,focus.ScaleY,1,320);
            };
            var info = new DockPanel { Margin = new Thickness(16,6,6,10), VerticalAlignment = VerticalAlignment.Bottom };
            var heart = Heart(g);
            DockPanel.SetDock(heart,Dock.Right);
            info.Children.Add(heart);
            if (g.Ready && !running.ContainsKey(g) && loading != g) {
                var play = IconButton("\uE768","Играть в " + g.name,() => Play(g),true);
                DockPanel.SetDock(play,Dock.Right);
                info.Children.Add(play);
            }
            var text = new StackPanel();
            text.Children.Add(Label(g.name,18,"White",true));
            string state = running.ContainsKey(g) ? "В игре" : g.Update ? "Есть обновление" : g.Ready ? "Установлена" : "Бесплатно";
            text.Children.Add(Label(state + "   ·   " + (history[g].last > 0 ? TimePlayed(g) + " в игре" : g.genre),13,Muted));
            var link = Btn(text,() => Open(tab,g));
            link.HorizontalContentAlignment = HorizontalAlignment.Left;
            link.Padding = new Thickness(0);
            link.Background = Brushes.Transparent;
            System.Windows.Automation.AutomationProperties.SetName(link,g.name);
            info.Children.Add(link);
            var backdrop = new Grid();
            backdrop.Children.Add(cover);
            backdrop.Children.Add(new Border { CornerRadius = cover.CornerRadius,
                Background = new LinearGradientBrush(Color.FromArgb(0,12,10,24),Color.FromArgb(255,12,10,24),90) });
            var open = Btn(backdrop,() => Open(tab,g));
            open.Background = Brushes.Transparent;
            open.Padding = open.Margin = new Thickness(0);
            open.HorizontalContentAlignment = HorizontalAlignment.Stretch;
            System.Windows.Automation.AutomationProperties.SetName(open,"Открыть " + g.name);
            tile.Children.Add(open);
            tile.Children.Add(info);
            grid.Children.Add(new Border { Background = Paint("#17142A"), Child = tile,
                Margin = new Thickness(0,0,12,12), CornerRadius = new CornerRadius(16) });
        }
        body.Children.Add(grid);
    }
}
