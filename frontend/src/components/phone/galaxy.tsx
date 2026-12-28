import { Bar, Glyph, Target, Text, useMoment, type Device, type GlyphName } from "./kit";
import { Site } from "./site";
import styles from "./Phone.module.css";

/** A Samsung Galaxy running One UI, light theme, 360 by 780. */
const W = 360;
const H = 780;
const NAV = 732;
const PAGE = "#f1f1f5";
const CARD = "#fdfdff";
const INK = "#17181c";
const SOFT = "#74767e";
const BLUE = "#2f6fed";
const EDGE = 10;

const Page = ({ fill = PAGE }: { fill?: string }) => <rect width={W} height={H} fill={fill} />;
const Card = ({ y, h, fill = CARD }: { y: number; h: number; fill?: string }) => (
  <rect x={EDGE} y={y} width={W - EDGE * 2} height={h} rx={26} fill={fill} />
);
const Rule = ({ y, x = 28 }: { y: number; x?: number }) => <path d={`M${x} ${y}H${W - 28}`} stroke="#e6e7ec" />;

/** One UI folds its big title into this bar. */
function TitleBar({ title }: { title: string }) {
  return (
    <>
      <Glyph name="back" x={28} y={66} color={INK} />
      <Text x={48} y={73} size={20} weight={600} fill={INK}>
        {title}
      </Text>
    </>
  );
}

function Toggle({ y }: { y: number }) {
  return (
    <>
      <rect x={294} y={y - 11} width={40} height={22} rx={11} fill={BLUE} />
      <circle cx={323} cy={y} r={8.5} fill="#fff" />
    </>
  );
}

function AppIcon({ x, y, name, fill, label, glyph = "#fff" }: {
  x: number;
  y: number;
  name: GlyphName;
  fill: string;
  label?: string;
  glyph?: string;
}) {
  return (
    <>
      <rect x={x - 28} y={y - 28} width={56} height={56} rx={20} fill={fill} />
      <Glyph name={name} x={x} y={y} size={32} color={glyph} stroke={2.1} />
      {label && (
        <Text x={x} y={y + 46} size={12} fill="#fff" anchor="middle">
          {label}
        </Text>
      )}
    </>
  );
}

function Home() {
  return (
    <>
      <defs>
        <linearGradient id="galaxy-sky" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#31407f" />
          <stop offset="0.55" stopColor="#7a78c4" />
          <stop offset="1" stopColor="#e3a9b4" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#galaxy-sky)" />
      <path d="M0 520C90 430 200 600 360 450V780H0z" fill="#fff" opacity={0.1} />
      <path d="M0 640C120 540 240 700 360 590V780H0z" fill="#fff" opacity={0.1} />
      <Text x={180} y={176} size={64} weight={300} fill="#fff" anchor="middle">
        10:08
      </Text>
      <Text x={180} y={206} size={16} fill="#fff" anchor="middle">
        Mon, 14 April
      </Text>
      <AppIcon x={54} y={470} name="image" fill="#e0457b" label="Gallery" />
      <AppIcon x={138} y={470} name="calendar" fill="#1fa67a" label="Calendar" />
      <AppIcon x={222} y={470} name="clock" fill="#4b4f9e" label="Clock" />
      <Target id="settings" x={194} y={532} w={56} h={56} r={20}>
        <AppIcon x={222} y={560} name="gear" fill="#5f7396" label="Settings" />
      </Target>
      <AppIcon x={306} y={470} name="cloud" fill="#3f8ff0" label="Weather" />
      <AppIcon x={54} y={560} name="folder" fill="#f0a020" label="My Files" />
      <AppIcon x={138} y={560} name="note" fill="#ee6a45" label="Notes" />
      <AppIcon x={306} y={560} name="heart" fill="#19a8a0" label="Health" />
      <circle cx={173} cy={628} r={3} fill="#fff" />
      <circle cx={187} cy={628} r={3} fill="#fff" opacity={0.45} />
      <AppIcon x={54} y={680} name="phone" fill="#1fb05c" />
      <AppIcon x={138} y={680} name="chat" fill="#3a78f2" />
      <AppIcon x={222} y={680} name="globe" fill="#6a55d8" />
      <AppIcon x={306} y={680} name="camera" fill="#e5405e" />
    </>
  );
}

const ROW = 64;
type Item = [icon: GlyphName, color: string, title: string, detail: string];
const SETTINGS: Item[][] = [
  [
    ["wifi", "#3b82f6", "Connections", "Wi-Fi  •  Bluetooth"],
    ["devices", "#3f6fe0", "Connected devices", "Quick Share  •  Auto"],
  ],
  [
    ["moon", "#6c5ce0", "Modes and Routines", "Modes  •  Routines"],
    ["sound", "#c253c9", "Sounds and vibration", "Sound mode  •  Ringtone"],
    ["bell", "#ef5f4c", "Notifications", "Status bar  •  Do not disturb"],
  ],
  [
    ["sun", "#5aa545", "Display", "Brightness  •  Eye comfort"],
    ["image", "#e8588a", "Wallpaper and style", "Wallpapers  •  Colours"],
    ["brush", "#a15bd6", "Themes", "Themes  •  Icons"],
  ],
  [
    ["home", "#3b82f6", "Home screen", "Layout  •  App icon badges"],
    ["lock", "#4f9b57", "Lock screen", "Screen lock type"],
  ],
  [
    ["shield", "#4a7be0", "Security and privacy", "Biometrics  •  Permissions"],
    ["pin", "#35a36b", "Location", "Location requests"],
    ["alert", "#e5534b", "Safety and emergency", "Medical info  •  Alerts"],
  ],
  [
    ["cloud", "#3f8ff0", "Accounts and backup", "Manage accounts"],
    ["user", "#5a86e8", "Google", "Google services"],
    ["star", "#ee9a1e", "Advanced features", "Labs  •  Side button"],
  ],
  [["heart", "#3fa66a", "Digital Wellbeing", "Screen time  •  App timers"]],
];
/** Where each group's card starts, below the title and the account card. */
const GROUP_TOPS = SETTINGS.map((_, i) => 290 + SETTINGS.slice(0, i).reduce((y, group) => y + group.length * ROW + 14, 0));

function Settings() {
  const { scroll } = useMoment();
  return (
    <>
      <Page />
      <g className={styles.scroll} style={{ transform: `translate(0px, ${-scroll}px)` }}>
        <Text x={180} y={132} size={34} fill={INK} anchor="middle">
          Settings
        </Text>
        <Glyph name="search" x={326} y={176} color={INK} />
        <Card y={200} h={76} />
        <circle cx={48} cy={238} r={22} fill="#c9d6f3" />
        <Glyph name="user" x={48} y={238} color="#4568b8" />
        <Text x={84} y={235} size={18} weight={600} fill={INK}>
          Samsung account
        </Text>
        <Bar x={84} y={246} w={126} />
        {SETTINGS.map((group, g) => {
          const top = GROUP_TOPS[g];
          return (
            <g key={group[0][2]}>
              <Card y={top} h={group.length * ROW} />
              {group.map(([icon, color, title, detail], i) => {
                const at = top + i * ROW;
                const row = (
                  <>
                    <circle cx={44} cy={at + 32} r={15} fill={color} />
                    <Glyph name={icon} x={44} y={at + 32} size={19} color="#fff" stroke={2.2} />
                    <Text x={74} y={at + 29} size={17} fill={INK}>
                      {title}
                    </Text>
                    <Text x={74} y={at + 48} size={12.5} fill={SOFT}>
                      {detail}
                    </Text>
                  </>
                );
                return (
                  <g key={title}>
                    {i > 0 && <Rule y={at} x={74} />}
                    {title === "Location" ? (
                      <Target id="location" x={EDGE} y={at} w={W - EDGE * 2} h={ROW}>
                        {row}
                      </Target>
                    ) : (
                      row
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
      <g className={styles.fade} opacity={scroll > 0 ? 1 : 0}>
        <rect width={W} height={92} fill={PAGE} />
        <Text x={24} y={73} size={20} weight={600} fill={INK}>
          Settings
        </Text>
        <Glyph name="search" x={326} y={66} color={INK} />
      </g>
      <rect y={NAV} width={W} height={H - NAV} fill={PAGE} />
    </>
  );
}

function Location() {
  return (
    <>
      <Page />
      <TitleBar title="Location" />
      <Card y={100} h={58} fill="#dbe6fd" />
      <Text x={28} y={136} size={18} weight={600} fill="#1f57c8">
        On
      </Text>
      <Toggle y={129} />
      <Card y={172} h={128} />
      <Text x={28} y={210} size={17} fill={INK}>
        App permissions
      </Text>
      <Rule y={236} />
      <Target id="services" x={EDGE} y={236} w={W - EDGE * 2} h={64} bottom={26}>
        <Text x={28} y={274} size={17} fill={INK}>
          Location services
        </Text>
      </Target>
      <Text x={28} y={334} size={14} weight={600} fill={SOFT}>
        Recent access
      </Text>
      <Card y={346} h={192} />
      {(["Maps", "Weather", "Camera"] as const).map((app, i) => {
        const at = 346 + i * 64;
        const [icon, color]: [GlyphName, string] = [["pin", "#35a36b"], ["cloud", "#3f8ff0"], ["camera", "#e5405e"]][i] as [GlyphName, string];
        return (
          <g key={app}>
            {i > 0 && <Rule y={at} x={74} />}
            <rect x={28} y={at + 16} width={32} height={32} rx={11} fill={color} />
            <Glyph name={icon} x={44} y={at + 32} size={19} color="#fff" stroke={2.2} />
            <Text x={74} y={at + 29} size={17} fill={INK}>
              {app}
            </Text>
            <Bar x={74} y={at + 39} w={92 + i * 16} h={8} />
          </g>
        );
      })}
    </>
  );
}

function Services() {
  const rows = ["Earthquake alerts", "Emergency Location Service", "Location Accuracy", "Location Sharing"];
  return (
    <>
      <Page />
      <TitleBar title="Location services" />
      <Text x={28} y={120} size={14} weight={600} fill={SOFT}>
        Improve accuracy
      </Text>
      <Card y={132} h={120} />
      <Text x={28} y={168} size={17} fill={INK}>
        Wi-Fi scanning
      </Text>
      <Toggle y={162} />
      <Rule y={192} />
      <Text x={28} y={228} size={17} fill={INK}>
        Bluetooth scanning
      </Text>
      <Toggle y={222} />
      <Card y={272} h={300} />
      {rows.map((title, i) => (
        <g key={title}>
          <Text x={28} y={308 + i * 60} size={17} fill={INK}>
            {title}
          </Text>
          <Rule y={332 + i * 60} />
        </g>
      ))}
      <Target id="timeline" x={EDGE} y={512} w={W - EDGE * 2} h={60} bottom={26}>
        <Text x={28} y={548} size={17} fill={INK}>
          Timeline
        </Text>
      </Target>
    </>
  );
}

/** Google's own page, so it looks like Google's rather than Samsung's. */
function Timeline() {
  return (
    <>
      <Page fill="#ffffff" />
      <Glyph name="arrow" x={30} y={66} color={INK} />
      <Text x={56} y={73} size={21} fill={INK}>
        Timeline
      </Text>
      <Glyph name="more" x={330} y={66} color={INK} />
      <rect x={20} y={104} width={320} height={150} rx={22} fill="#e6f0fd" />
      <path d="M70 212C110 150 150 226 196 176S268 140 292 150" fill="none" stroke="#4285f4" strokeWidth={5} strokeLinecap="round" strokeDasharray="1 11" />
      <circle cx={70} cy={212} r={8} fill="#34a853" />
      <Glyph name="pin" x={292} y={136} size={42} color="#ea4335" stroke={2.4} />
      {[0, 1].map((i) => (
        <g key={i}>
          <Glyph name={i ? "clock" : "devices"} x={38} y={300 + i * 68} color="#5f6368" />
          <Bar x={70} y={287 + i * 68} w={i ? 150 : 190} h={11} />
          <Bar x={70} y={306 + i * 68} w={i ? 220 : 130} h={8} fill="#e8eaef" />
        </g>
      ))}
      <path d="M20 404H340" stroke="#e6e7ec" />
      <Target id="export" x={0} y={412} w={W} h={68}>
        <Glyph name="download" x={38} y={446} color="#5f6368" />
        <Text x={70} y={452} size={17} fill={INK}>
          Export Timeline data
        </Text>
      </Target>
      <Glyph name="close" x={38} y={514} color="#5f6368" />
      <Bar x={70} y={509} w={170} h={11} />
    </>
  );
}

function Confirm() {
  return (
    <>
      <rect x={12} y={510} width={336} height={210} rx={28} fill={CARD} />
      <Text x={36} y={554} size={19} weight={600} fill={INK}>
        Export Timeline data
      </Text>
      <Bar x={36} y={580} w={272} />
      <Bar x={36} y={600} w={288} />
      <Bar x={36} y={620} w={164} />
      <Text x={96} y={687} size={17} weight={600} fill={INK} anchor="middle">
        Cancel
      </Text>
      <path d="M180 672v18" stroke="#d5d7de" />
      <Target id="continue" x={186} y={656} w={150} h={50} r={25} touch={[316, 692]}>
        <Text x={261} y={687} size={17} weight={600} fill={BLUE} anchor="middle">
          Continue
        </Text>
      </Target>
    </>
  );
}

function FileTile({ x, y, w = 156 }: { x: number; y: number; w?: number }) {
  return (
    <>
      <rect x={x} y={y} width={w} height={128} rx={16} fill="#fff" stroke="#e0e2e9" />
      <rect x={x} y={y} width={w} height={82} rx={16} fill="#eceef4" />
      <Glyph name="file" x={x + w / 2} y={y + 42} size={34} color="#a9aebb" />
      <Bar x={x + 14} y={y + 100} w={w - 56} />
    </>
  );
}

function Picker() {
  return (
    <>
      <Page fill="#fafafc" />
      <Glyph name="menu" x={30} y={66} color={INK} />
      <Text x={56} y={73} size={21} fill={INK}>
        Downloads
      </Text>
      <Glyph name="search" x={292} y={66} color={INK} />
      <Glyph name="more" x={330} y={66} color={INK} />
      <Text x={20} y={124} size={14} weight={600} fill={SOFT}>
        Files in Downloads
      </Text>
      <FileTile x={16} y={140} />
      <FileTile x={188} y={140} />
      <FileTile x={16} y={284} />
      <rect y={644} width={W} height={H - 644} fill="#fff" />
      <path d={`M0 644H${W}`} stroke="#e0e2e9" />
      <Glyph name="file" x={32} y={688} color="#5f6368" />
      <Text x={56} y={693} size={16} fill={INK}>
        Timeline.json
      </Text>
      <path d="M56 704H226" stroke={BLUE} strokeWidth={2} />
      <Target id="save" x={244} y={666} w={100} h={46} r={23} touch={[330, 704]}>
        <rect x={244} y={666} width={100} height={46} rx={23} fill={BLUE} />
        <Text x={294} y={695} size={17} weight={600} fill="#fff" anchor="middle">
          Save
        </Text>
      </Target>
    </>
  );
}

function Saved() {
  return (
    <>
      <Timeline />
      <rect x={10} y={42} width={340} height={78} rx={26} fill={CARD} stroke="#dfe1e8" />
      <circle cx={46} cy={81} r={18} fill="#35a36b" />
      <Glyph name="check" x={46} y={81} color="#fff" stroke={2.4} />
      <Text x={78} y={78} size={17} weight={600} fill={INK}>
        Export complete
      </Text>
      <Bar x={78} y={90} w={150} />
    </>
  );
}

/** Samsung Internet: address on top, a row of buttons below. */
function Browser({ drawing }: { drawing?: boolean }) {
  return (
    <>
      <Site width={W} top={92} bottom={682} drawing={drawing} />
      <rect x={14} y={44} width={332} height={38} rx={19} fill="#1f2b52" />
      <Glyph name="lock" x={36} y={62} size={17} color="#a3b0d9" />
      <Text x={180} y={68} size={15} fill="#edf1fb" anchor="middle">
        Timeline
      </Text>
      <rect y={682} width={W} height={H - 682} fill="#0c1430" />
      {(["back", "forward", "home", "bookmark", "tabs", "menu"] as const).map((name, i) => (
        <Glyph key={name} name={name} x={36 + i * 57.6} y={708} size={22} color="#a3b0d9" />
      ))}
    </>
  );
}

function Browse() {
  return (
    <>
      <Page fill="#fafafc" />
      <Glyph name="menu" x={30} y={66} color={INK} />
      <Text x={56} y={73} size={21} fill={INK}>
        Recent
      </Text>
      <Glyph name="search" x={292} y={66} color={INK} />
      <Glyph name="more" x={330} y={66} color={INK} />
      <Text x={20} y={124} size={14} weight={600} fill={SOFT}>
        Recent files
      </Text>
      <Target id="file" x={16} y={140} w={156} h={128} r={16}>
        <rect x={16} y={140} width={156} height={128} rx={16} fill="#fff" stroke="#e0e2e9" />
        <rect x={16} y={140} width={156} height={82} rx={16} fill="#dbe6fd" />
        <Glyph name="route" x={94} y={182} size={38} color={BLUE} />
        <Text x={94} y={250} size={15} weight={600} fill={INK} anchor="middle">
          Timeline.json
        </Text>
      </Target>
      <FileTile x={188} y={140} />
      <FileTile x={16} y={284} />
      <FileTile x={188} y={284} />
    </>
  );
}

function Chrome({ color, foot }: { color: string; foot: string }) {
  return (
    <>
      <circle cx={180} cy={20} r={8} fill="#05060a" />
      <g className={styles.chrome} fill={color} stroke={color}>
        <text x={24} y={26} fontSize={14} fontWeight={600} stroke="none">
          10:08
        </text>
        <path d="M282 18.5a10.5 10.5 0 0 1 14 0M285 22a6 6 0 0 1 8 0" fill="none" strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={289} cy={25.5} r={1.5} stroke="none" />
        <path d="M303 26v-3M307 26v-6M311 26v-9M315 26V14" strokeWidth={2.4} strokeLinecap="round" />
        <rect x={322} y={14} width={20} height={12} rx={4} stroke="none" />
      </g>
      {/* Samsung's navigation buttons: recents, home, back */}
      <g className={styles.chrome} stroke={foot}>
        <path d="M84 749v14M91 749v14M98 749v14" strokeWidth={2} strokeLinecap="round" />
        <rect x={172} y={748} width={16} height={16} rx={5} fill="none" strokeWidth={2} />
        <path d="M273 749l-7.5 7 7.5 7" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </>
  );
}

export const galaxy: Device = {
  width: W,
  height: H,
  font: '"One UI Sans", SamsungOne, Roboto, system-ui, sans-serif',
  Chrome,
  screens: {
    home: { enter: "fade", bar: "light", Body: Home },
    settings: { enter: "open", bar: "dark", Body: Settings },
    location: { enter: "push", bar: "dark", Body: Location },
    services: { enter: "push", bar: "dark", Body: Services },
    timeline: { enter: "push", bar: "dark", Body: Timeline },
    confirm: { enter: "sheet", bar: "light", Body: Confirm },
    picker: { enter: "push", bar: "dark", Body: Picker },
    saved: { enter: "fade", bar: "dark", Body: Saved },
    site: { enter: "open", bar: "light", Body: Browser },
    browse: { enter: "sheet", bar: "dark", Body: Browse },
    drawing: { enter: "fade", bar: "light", Body: () => <Browser drawing /> },
  },
};
