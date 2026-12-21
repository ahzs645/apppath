// Built with Web Sim's SDK-free UIKit declarations and compiler.
#import "Declarations.h"

@interface Records : UIViewController {
    UILabel *count, *stop, *status;
    UIButton *add, *remove, *save;
    NSInteger copies, taps, saved;
}
@end

@implementation Records
- (UILabel *)line:(NSString *)text at:(CGFloat)y {
    UILabel *v = [[UILabel alloc] init];
    v.text = text;
    v.textAlignment = NSTextAlignmentCenter;
    v.font = [UIFont systemFontOfSize:17];
    v.textColor = [UIColor labelColor];
    v.frame = CGRectMake(6,y,390,34);
    [self.view addSubview:v];
    return v;
}
- (UIButton *)button:(NSString *)title at:(CGFloat)y {
    UIButton *v = [UIButton buttonWithType:UIButtonTypeSystem];
    [v setTitle:title forState:UIControlStateNormal];
    [v setTitleColor:[UIColor labelColor] forState:UIControlStateNormal];
    v.frame = CGRectMake(91,y,220,46);
    v.layer.cornerRadius = 23;
    v.titleLabel.font = [UIFont boldSystemFontOfSize:16];
    [v addTarget:self action:@selector(press:) forControlEvents:UIControlEventTouchUpInside];
    [self.view addSubview:v];
    return v;
}
- (void)press:(UIButton *)sender {
    if (sender == add) copies++;
    else if (sender == remove) { if (copies > 0) copies--; }
    else if (sender == save) saved = !saved;
    else taps++;
    count.text = [NSString stringWithFormat:@"Copies: %ld  ·  $%ld", (long)copies, (long)(copies * 42)];
    stop.text = saved ? @"Stop 180053 saved" : @"Stop 180053";
    [save setTitle:saved ? @"Remove stop" : @"Save stop" forState:UIControlStateNormal];
    status.text = [NSString stringWithFormat:@"Button taps: %ld", (long)taps];
}
- (void)viewDidLoad {
    [super viewDidLoad];
    copies = 1;
    self.view.backgroundColor = [UIColor systemBackgroundColor];
    [self line:@"TCGer  /  Favorites Binder" at:78].font = [UIFont boldSystemFontOfSize:18];
    [self line:@"Charizard ex  ·  Paldean Fates" at:115];
    count = [self line:@"Copies: 1  ·  $42" at:151];
    remove = [self button:@"Remove" at:192];
    remove.frame = CGRectMake(56,192,134,46);
    add = [self button:@"Add copy" at:192];
    add.frame = CGRectMake(212,192,134,46);
    [self line:@"PGMaps Field  /  Transit" at:270].font = [UIFont boldSystemFontOfSize:18];
    [self line:@"N Nechako Rd at Arend Dr" at:308];
    stop = [self line:@"Stop 180053" at:344];
    save = [self button:@"Save stop" at:388];
    [self button:@"Glass button" at:537];
    [self button:@"Prominent action" at:600];
    status = [self line:@"Button taps: 0" at:724];
}
@end

@interface LabDelegate : UIResponder <UIApplicationDelegate>
@property(nonatomic, strong) UIWindow *window;
@end

@implementation LabDelegate
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
    self.window = [[UIWindow alloc] initWithFrame:[UIScreen mainScreen].bounds];
    self.window.rootViewController = [[Records alloc] init];
    [self.window makeKeyAndVisible];
    return YES;
}
@end
int main(int argc, char **argv) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass([LabDelegate class]));
    }
}
