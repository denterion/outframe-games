using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;

[assembly: System.Reflection.AssemblyVersion("1.1.0.0")]
[assembly: System.Reflection.AssemblyProduct("OUTFRAME Launcher")]

partial class Launcher : Window {
    const string Mint = "#65F6D3", Ink = "#0B0B14", Muted = "#B7BDCD", PanelColor = "#28273D";
    static readonly FontFamily Display = new FontFamily(new Uri("pack://application:,,,/"), "./fonts/#Unbounded");
    readonly Game[] games = Catalog.Read();
    readonly StackPanel rail = new StackPanel(), body = new StackPanel();
    readonly ScrollViewer scroll = new ScrollViewer();
    readonly TextBlock status = Label("Проверяем версии…", 13, Muted);
    readonly Button sync = Btn("Проверить обновления");
    readonly TextBlock title = Label("Главная",26,"White",true);
    Game selected, loading;
    string tab = "Главная";
    System.Threading.CancellationTokenSource cancel;
    bool closing;
    bool syncing;
    Button progress;
    string percent;

    [STAThread]
    static void Main() {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        new Application().Run(new Launcher());
    }

    static Brush Paint(string hex) {
        return new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));
    }

    static TextBlock Label(string text, double size, string color = "White", bool bold = false) {
        var label = new TextBlock { Text = text, FontSize = size, Foreground = Paint(color),
            TextWrapping = TextWrapping.Wrap, FontWeight = bold ? FontWeights.Bold : FontWeights.Normal,
            Margin = new Thickness(0,4,0,6) };
        if (bold && size >= 18) label.FontFamily = Display;
        return label;
    }

    static readonly ControlTemplate TemplateButton = (ControlTemplate)XamlReader.Parse(@"
      <ControlTemplate xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' TargetType='Button'>
        <Border Name='box' Background='{TemplateBinding Background}' CornerRadius='8' Padding='{TemplateBinding Padding}'
                BorderThickness='2' BorderBrush='Transparent'>
          <ContentPresenter VerticalAlignment='Center' HorizontalAlignment='{TemplateBinding HorizontalContentAlignment}'/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='box' Property='BorderBrush' Value='#99FFFFFF'/></Trigger>
          <Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='box' Property='BorderBrush' Value='White'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter TargetName='box' Property='Opacity' Value='0.6'/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate>");

    static void Tween(Animatable target, DependencyProperty prop, double from, double to, int ms) {
        if (!SystemParameters.ClientAreaAnimation) return;
        target.BeginAnimation(prop,new DoubleAnimation(from,to,TimeSpan.FromMilliseconds(ms)) {
            EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } });
    }

    static void Reveal(UIElement element, int shift) {
        var offset = new TranslateTransform();
        element.RenderTransform = offset;
        Tween(offset,TranslateTransform.YProperty,shift,0,420);
        if (SystemParameters.ClientAreaAnimation)
            element.BeginAnimation(OpacityProperty,new DoubleAnimation(.35,1,TimeSpan.FromMilliseconds(280)));
    }

    static Button Btn(object text, Action action = null, bool primary = false) {
        var b = new Button { Content = text, Template = TemplateButton, FontSize = 14, FontWeight = FontWeights.SemiBold,
            Background = Paint(primary ? Mint : PanelColor), Foreground = Paint(primary ? Ink : "White"),
            Padding = new Thickness(14,10,14,10), Margin = new Thickness(0,3,6,3), Cursor = System.Windows.Input.Cursors.Hand };
        var lift = new TranslateTransform();
        b.RenderTransform = lift;
        b.MouseEnter += delegate { Tween(lift, TranslateTransform.YProperty, lift.Y, -2, 170); };
        b.MouseLeave += delegate { Tween(lift, TranslateTransform.YProperty, lift.Y, 0, 170); };
        if (action != null) b.Click += delegate { action(); };
        return b;
    }

    static readonly System.Collections.Generic.Dictionary<string,BitmapImage> images = new System.Collections.Generic.Dictionary<string,BitmapImage>();
    static Image Art(string path) {
        if (images.ContainsKey(path)) return new Image { Source = images[path], Stretch = Stretch.UniformToFill };
        var bitmap = new BitmapImage();
        using (var stream = Catalog.Resource(path)) {
            bitmap.BeginInit();
            bitmap.CacheOption = BitmapCacheOption.OnLoad;
            bitmap.StreamSource = stream;
            bitmap.EndInit();
            bitmap.Freeze();
            images[path] = bitmap;
        }
        return new Image { Source = bitmap, Stretch = Stretch.UniformToFill };
    }

    Launcher() {
        Icon = Art("mark.png").Source;
        Title = "OUTFRAME Games";
        Width = Math.Min(1240, SystemParameters.WorkArea.Width);
        Height = Math.Min(810, SystemParameters.WorkArea.Height);
        MinWidth = 790; MinHeight = 540;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        Background = Paint(Ink);
        FontFamily = new FontFamily("Bahnschrift, Segoe UI");
        InitLibrary();
        var root = new DockPanel { Background = Paint(Ink) };
        root.Resources.Add(typeof(System.Windows.Controls.Primitives.ScrollBar),XamlReader.Parse(@"
          <Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' TargetType='ScrollBar'>
            <Setter Property='Width' Value='10'/>
            <Setter Property='Template'>
              <Setter.Value>
                <ControlTemplate TargetType='ScrollBar'>
                  <Track Name='PART_Track' Orientation='Vertical' IsDirectionReversed='True'>
                    <Track.DecreaseRepeatButton><RepeatButton Command='ScrollBar.PageUpCommand' Opacity='0'/></Track.DecreaseRepeatButton>
                    <Track.Thumb><Thumb><Thumb.Template><ControlTemplate TargetType='Thumb'>
                      <Border Background='#465064' Margin='1,0,3,0' CornerRadius='3'/>
                    </ControlTemplate></Thumb.Template></Thumb></Track.Thumb>
                    <Track.IncreaseRepeatButton><RepeatButton Command='ScrollBar.PageDownCommand' Opacity='0'/></Track.IncreaseRepeatButton>
                  </Track>
                </ControlTemplate>
              </Setter.Value>
            </Setter>
          </Style>"));
        var left = new DockPanel { Width = 223, Background = Paint("#131321"), LastChildFill = true };
        var bottom = new StackPanel { Margin = new Thickness(14,8,8,18) };
        bottom.Children.Add(meter);
        bottom.Children.Add(bar);
        bottom.Children.Add(status);
        bottom.Children.Add(sync);
        sync.Click += async delegate { await Refresh(); };
        DockPanel.SetDock(bottom,Dock.Bottom);
        left.Children.Add(bottom);
        rail.Margin = new Thickness(14,18,8,8);
        left.Children.Add(new ScrollViewer { Content = rail, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
        root.Children.Add(left);
        var content = new DockPanel();
        var header = new DockPanel { Margin = new Thickness(25,15,24,14) };
        var field = new DockPanel();
        var glass = Glyph("\uE721");
        glass.Margin = new Thickness(0,0,9,0);
        field.Children.Add(glass);
        var input = new Grid();
        var hint = Label("Поиск игр",14,Muted);
        hint.IsHitTestVisible = false;
        search.TextChanged += delegate { hint.Visibility = search.Text.Length == 0 ? Visibility.Visible : Visibility.Hidden; };
        input.Children.Add(hint);
        input.Children.Add(search);
        field.Children.Add(input);
        var box = new Border { Child = field, CornerRadius = new CornerRadius(8), Padding = new Thickness(14,6,6,6), Background = Paint(PanelColor) };
        DockPanel.SetDock(box,Dock.Right);
        header.Children.Add(box);
        header.Children.Add(title);
        DockPanel.SetDock(header,Dock.Top);
        content.Children.Add(header);
        scroll.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
        scroll.Content = body;
        content.Children.Add(scroll);
        root.Children.Add(content);
        var layers = new Grid();
        layers.Children.Add(root);
        layers.Children.Add(viewer);
        Content = layers;
        PreviewKeyDown += (s,e) => {
            if (!viewer.IsVisible) return;
            if (e.Key == Key.Escape) CloseGallery();
            else if (e.Key == Key.Left || e.Key == Key.Right) MoveShot(e.Key == Key.Left ? -1 : 1);
            else return;
            e.Handled = true;
        };
        Loaded += async delegate {
            Draw();
            Reveal(body,26);
            try {
                await Task.Run(() => {
                    foreach (var g in games)
                        if (File.Exists(g.PathToGame)) g.installed = Catalog.Hash(g.PathToGame);
                });
            } catch (Exception e) { Error(e); }
            await Refresh();
        };
        Closing += (s,e) => {
            if (cancel != null) {
                e.Cancel = true;
                closing = true;
                cancel.Cancel();
            }
        };
        sync.IsEnabled = false;
    }

    void Error(Exception e) {
        MessageBox.Show(this,e.Message,Title,MessageBoxButton.OK,MessageBoxImage.Warning);
    }

    async Task Refresh() {
        syncing = true;
        sync.IsEnabled = false;
        status.Text = "Проверяем версии…";
        Draw();
        try {
            await Catalog.Refresh(games);
            status.Text = "●  Проверено в " + DateTime.Now.ToString("HH:mm");
            status.Foreground = Paint(Mint);
            status.ToolTip = null;
        } catch (Exception e) {
            status.Text = "Не удалось обновить каталог";
            status.Foreground = Paint("#FFB898");
            status.ToolTip = e.Message;
        }
        syncing = false;
        sync.IsEnabled = true;
        Draw();
    }

    async void Download(Game g) {
        loading = g;
        percent = "0%";
        sync.IsEnabled = false;
        var clock = Stopwatch.StartNew();
        bar.Value = 0;
        meter.Text = g.name;
        using (cancel = new System.Threading.CancellationTokenSource())
        using (var transfer = new WebClient()) {
            Draw();
            transfer.DownloadProgressChanged += (s,e) => {
                bar.Value = Math.Min(100,e.BytesReceived * 100.0 / g.build.size);
                percent = (int)bar.Value + "%";
                meter.Text = g.name + "   " + percent + "\n" + Math.Round(e.BytesReceived/1e6) + " / " + Math.Round(g.build.size/1e6)
                    + " МБ   ·   " + Math.Round(e.BytesReceived/1e6/Math.Max(.1,clock.Elapsed.TotalSeconds),1) + " МБ/с";
                if (progress != null) progress.Content = "Отменить  ·  " + percent;
            };
            try { await Catalog.Install(g, transfer, cancel.Token); }
            catch (OperationCanceledException) {}
            catch (Exception e) { Error(e); }
        }
        cancel = null;
        loading = null;
        if (closing) { Close(); return; }
        sync.IsEnabled = true;
        Draw();
    }

    void Open(string section, Game g = null) {
        tab = section; selected = g;
        search.Clear();
        Draw();
        scroll.ScrollToTop();
        Reveal(body,18);
    }

    void Draw() {
        rail.Children.Clear();
        body.Children.Clear();
        progress = null;
        Sidebar();
        bar.Visibility = meter.Visibility = loading == null ? Visibility.Collapsed : Visibility.Visible;
        title.Text = query.Length > 0 ? "Результаты" : selected == null ? tab : "Об игре";
        if (query.Length > 0) {
            var results = games.Where(g => (g.name + " " + g.genre).IndexOf(query,StringComparison.OrdinalIgnoreCase) >= 0).ToArray();
            if (results.Length > 0) Shelf(results);
            else Section().Children.Add(Label("Игр с таким названием или жанром нет.",16,Muted));
            return;
        }
        if (selected != null) { Details(selected); return; }
        var sorted = games.OrderByDescending(g => history[g].last).ToArray();
        if (tab == "Главная") {
            Hero(featured);
            body.Children.Add(new Border { Padding = new Thickness(26,0,0,10), Child = Label("Все игры",20,"White",true) });
            Shelf(games);
            if (games.Any(g => g.latest != null)) {
                var releases = Section();
                releases.Children.Add(Label("Последние релизы",21,"White",true));
                foreach (var g in games.Where(x => x.latest != null).OrderByDescending(x => x.latest.published_at)) {
                    var item = new DockPanel();
                    var date = Label(g.latest.published_at.Substring(0,10),13,Muted);
                    DockPanel.SetDock(date,Dock.Right);
                    item.Children.Add(date);
                    item.Children.Add(Label(g.latest.name ?? g.latest.tag_name,14));
                    var link = Btn(item,() => Open("Обновления",g));
                    link.HorizontalContentAlignment = HorizontalAlignment.Stretch;
                    releases.Children.Add(link);
                }
            }
            return;
        }
        if (tab == "Библиотека" || tab == "Избранное") {
            var list = sorted.Where(g => tab == "Библиотека" ? g.Ready : history[g].favorite).ToArray();
            if (list.Length > 0) { Shelf(list); return; }
            var empty = Section();
            empty.Children.Add(Label(tab == "Библиотека" ? "Установленные игры появятся здесь." : "Нажми на сердечко рядом с игрой, чтобы сохранить её здесь.",18,Muted));
            empty.Children.Add(Btn("Все игры",() => Open("Главная"),true));
            return;
        }
        if (tab == "Загрузки") {
            var section = Section();
            section.Children.Add(Label(loading == null ? "Нет активных загрузок" : "Скачивается " + loading.name,21,"White",true));
            if (loading != null) Actions(section,loading);
            section.Children.Add(Label("На диске",19,"White",true));
            foreach (var g in sorted.Where(x => x.Ready)) {
                section.Children.Add(Label(g.name + "    ·    " + Math.Round(new FileInfo(g.PathToGame).Length/1e6) + " МБ",16,Muted));
                var folder = Btn("Открыть папку",() => {
                    try { Process.Start(Path.GetDirectoryName(g.PathToGame)); }
                    catch (Exception e) { Error(e); }
                });
                folder.HorizontalAlignment = HorizontalAlignment.Left;
                section.Children.Add(folder);
            }
            if (!games.Any(g => g.Ready)) section.Children.Add(Label("Пока нет установленных игр.",15,Muted));
            return;
        }
        foreach (var g in games.OrderByDescending(x => x.Update).ThenByDescending(x => x.latest == null ? "" : x.latest.published_at))
            Notes(g);
    }

    StackPanel Section() {
        var p = new StackPanel { Margin = new Thickness(32,12,32,14) };
        body.Children.Add(p);
        return p;
    }

    void Actions(Panel parent, Game g) {
        var row = new WrapPanel { Margin = new Thickness(0,12,0,0) };
        if (g == loading) {
            progress = Btn("Отменить  ·  " + percent,() => cancel.Cancel());
            row.Children.Add(progress);
        } else {
            if (running.ContainsKey(g)) row.Children.Add(Label("●  В игре",16,Mint,true));
            else if (g.Ready) row.Children.Add(Btn("▶   Играть",() => Play(g),!g.Update));
            if (!running.ContainsKey(g) && g.build != null && (!g.Ready || g.Update)) {
                var b = Btn((g.Update ? "Обновить" : "Установить") + "  ·  " + Math.Round(g.build.size/1e6) + " МБ", () => Download(g),true);
                b.IsEnabled = loading == null && !syncing;
                row.Children.Add(b);
            }
        }
        if (selected == null) row.Children.Add(Btn("Об игре",() => Open(tab,g)));
        else row.Children.Add(Btn("Трейлер  ↗",() => {
            try { Process.Start("https://denterion.github.io/outframe-games/" + g.slug + ".html#trailer"); }
            catch (Exception e) { Error(e); }
        }));
        row.Children.Add(Heart(g));
        parent.Children.Add(row);
    }

    bool animateHero;
    void Hero(Game g) {
        var frame = new Grid { Margin = new Thickness(24,0,24,18), MinHeight = compact ? 315 : 350 };
        var art = new ImageBrush(Art(g.image).Source) { Stretch = Stretch.UniformToFill, AlignmentX = AlignmentX.Right };
        var radius = new CornerRadius(26,26,26,6);
        var zoom = new ScaleTransform(1,1,.6,.5);
        art.RelativeTransform = zoom;
        if (animateHero) {
            Tween(zoom,ScaleTransform.ScaleXProperty,1.14,1,950);
            Tween(zoom,ScaleTransform.ScaleYProperty,1.14,1,950);
        }
        frame.Children.Add(new Border { Background = art, CornerRadius = radius });
        var fade = new LinearGradientBrush { StartPoint = new Point(0,0), EndPoint = new Point(1,0) };
        fade.GradientStops.Add(new GradientStop(Color.FromArgb(255,27,22,49),0));
        fade.GradientStops.Add(new GradientStop(Color.FromArgb(228,21,17,40),compact ? .6 : .37));
        fade.GradientStops.Add(new GradientStop(Color.FromArgb(15,12,16,27),1));
        var copy = new StackPanel { VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(30,26,18,30),
            MaxWidth = 440, HorizontalAlignment = HorizontalAlignment.Left };
        copy.Children.Add(Label(g.genre,14,"#C5B7FF",true));
        var headline = Label(compact ? g.name : g.name.Replace(" через ", "\nчерез "),compact ? 30 : 39,"White",true);
        copy.Children.Add(headline);
        if (animateHero) Reveal(copy,24);
        animateHero = false;
        copy.Children.Add(Label(g.subtitle,15,Mint,true));
        copy.Children.Add(Label(g.description,15));
        Actions(copy,g);
        if (history[g].last > 0) copy.Children.Add(Label("В игре " + TimePlayed(g) + "   ·   Последний запуск " +
            new DateTime(history[g].last).ToString("dd.MM.yyyy HH:mm"),13,Muted));
        frame.Children.Add(new Border { Background = fade, Child = copy, CornerRadius = radius });
        if (selected == null && games.Length > 1) {
            var pager = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0,0,14,14),
                HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom };
            var index = Array.IndexOf(games,g);
            if (compact) {
                pager.VerticalAlignment = VerticalAlignment.Top;
                pager.Margin = new Thickness(0,18,14,0);
                pager.Children.Add(IconButton("\uE76C","Следующая игра",() => { featured = games[(index+1)%games.Length]; animateHero = true; Draw(); }));
            } else {
                pager.Children.Add(IconButton("\uE76B","Предыдущая игра",() => { featured = games[(index+games.Length-1)%games.Length]; animateHero = true; Draw(); }));
                pager.Children.Add(IconButton("\uE76C","Следующая игра",() => { featured = games[(index+1)%games.Length]; animateHero = true; Draw(); }));
            }
            frame.Children.Add(pager);
        }
        body.Children.Add(frame);
    }

    void Notes(Game g) {
        var section = Section();
        section.Children.Add(Label(selected == null ? g.name : "Последнее обновление",23,"White",true));
        if (g.latest != null) {
            var r = g.latest;
            section.Children.Add(Label(r.published_at.Substring(0,10) + "   /   " + (r.name ?? r.tag_name),15,Mint));
            section.Children.Add(Label(r.Notes,16,Muted));
        } else section.Children.Add(Label(syncing ? "Загрузка…" : "Нет данных о релизе",15,Muted));
        if (selected == null) Actions(section,g);
    }

    readonly DockPanel viewer = new DockPanel { Background = Paint("#F8090914"), Visibility = Visibility.Collapsed };
    readonly Image fullShot = new Image { Stretch = Stretch.Uniform, Margin = new Thickness(18,0,18,8) };
    readonly TextBlock caption = Label("",15);
    int currentShot, sourceShot;
    Panel thumbnails;

    void MoveShot(int step) {
        var shots = selected.screenshots;
        currentShot = (currentShot + step + shots.Length) % shots.Length;
        var shot = shots[currentShot];
        fullShot.Source = Art(shot[0]).Source;
        System.Windows.Automation.AutomationProperties.SetName(fullShot,shot[1]);
        caption.Text = (currentShot + 1) + " / " + shots.Length + "     " + shot[1];
    }

    void CloseGallery() {
        viewer.Visibility = Visibility.Collapsed;
        fullShot.Source = null;
        ((Grid)Content).Children[0].IsEnabled = true;
        thumbnails.Children[sourceShot].Focus();
    }

    void ShowShot(int index) {
        if (viewer.Children.Count == 0) {
            var top = new DockPanel { Margin = new Thickness(18,10,12,8) };
            var close = IconButton("\uE8BB","Закрыть (Esc)",CloseGallery);
            DockPanel.SetDock(close,Dock.Right);
            top.Children.Add(close);
            top.Children.Add(Label("Кадры из игры",19,"White",true));
            DockPanel.SetDock(top,Dock.Top);
            viewer.Children.Add(top);
            var bottom = new DockPanel { Margin = new Thickness(18,0,12,14) };
            var next = IconButton("\uE76C","Следующий кадр",() => MoveShot(1));
            DockPanel.SetDock(next,Dock.Right);
            bottom.Children.Add(next);
            bottom.Children.Add(IconButton("\uE76B","Предыдущий кадр",() => MoveShot(-1)));
            caption.HorizontalAlignment = HorizontalAlignment.Center;
            caption.VerticalAlignment = VerticalAlignment.Center;
            bottom.Children.Add(caption);
            DockPanel.SetDock(bottom,Dock.Bottom);
            viewer.Children.Add(bottom);
            viewer.Children.Add(fullShot);
            KeyboardNavigation.SetTabNavigation(viewer,KeyboardNavigationMode.Cycle);
        }
        sourceShot = currentShot = index;
        MoveShot(0);
        ((Grid)Content).Children[0].IsEnabled = false;
        viewer.Visibility = Visibility.Visible;
        viewer.MoveFocus(new TraversalRequest(FocusNavigationDirection.First));
        Reveal(viewer,10);
    }

    void Details(Game g) {
        var back = Btn("←  " + tab,() => Open(tab));
        back.HorizontalAlignment = HorizontalAlignment.Left;
        back.Margin = new Thickness(24,12,0,12);
        body.Children.Add(back);
        Hero(g);
        var shots = new System.Windows.Controls.Primitives.UniformGrid {
            Rows = 1, Height = 96, Margin = new Thickness(24,0,18,8) };
        thumbnails = shots;
        foreach (var shot in g.screenshots) {
            var index = shots.Children.Count;
            var b = Btn(Art(shot[0]),() => ShowShot(index));
            b.ToolTip = shot[1];
            System.Windows.Automation.AutomationProperties.SetName(b,shot[1]);
            b.Padding = new Thickness(0);
            shots.Children.Add(b);
        }
        body.Children.Add(shots);
        var story = Section();
        story.Children.Add(Label(g.storyTitle,25,"White",true));
        foreach (var p in g.story) story.Children.Add(Label(p,16,Muted));
        story.Children.Add(Label("Как играть",21,"White",true));
        story.Children.Add(Label(g.guide,16,Muted));
        story.Children.Add(Label("Управление",21,"White",true));
        foreach (var pair in g.controls) {
            var line = new DockPanel();
            var keys = Label(pair[0],14,Mint,true);
            keys.Width = 178;
            line.Children.Add(keys);
            line.Children.Add(Label(pair[1],14,Muted));
            story.Children.Add(line);
        }
        Notes(g);
    }
}
