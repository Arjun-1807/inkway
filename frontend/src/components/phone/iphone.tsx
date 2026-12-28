import type { ReactNode } from "react";
import { Bar, Glyph, Target, Text, Town, useMoment, type Device, type GlyphName } from "./kit";
import { Site } from "./site";
import styles from "./Phone.module.css";

/** An iPhone running iOS, light mode, 393 by 852. */
const W = 393;
const H = 852;
const INK = "#000000";
const SOFT = "#8a8a8e";
const BLUE = "#007aff";
const GROUPED = "#f2f2f7";
const LINE = "#d8d8dc";

const Page = ({ fill = "#ffffff" }: { fill?: string }) => <rect width={W} height={H} fill={fill} />;
const Rule = ({ y, x = 20, to = W }: { y: number; x?: number; to?: number }) => (
  <path d={`M${x} ${y}H${to}`} stroke={LINE} strokeWidth={0.8} />
);

/** A sheet that runs off the bottom of the screen. */
const Sheet = ({ y, fill = GROUPED }: { y: number; fill?: string }) => (
  <path d={`M0 ${y + 14}a14 14 0 0 1 14-14H${W - 14}a14 14 0 0 1 14 14V${H}H0z`} fill={fill} />
);

function AppIcon({ x, y, fill, label, children }: { x: number; y: number; fill: string; label?: string; children: ReactNode }) {
  return (
    <>
      <rect x={x - 31} y={y - 31} width={62} height={62} rx={15} fill={fill} />
      {children}
      {label && (
        <Text x={x} y={y + 48} size={12} weight={500} fill="#fff" anchor="middle">
          {label}
        </Text>
      )}
    </>
  );
}

/** A map pin in four colours, close enough to know which app to look for. */
function MapsIcon({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.5)`}>
      <path d="M0 15s10-9 10-17a10 10 0 0 0-20 0C-10 6 0 15 0 15z" fill="#34a853" />
      <path d="M0-2L7.5-8.6A10 10 0 0 0-3-11.5z" fill="#4285f4" />
      <path d="M0-2L-3-11.5A10 10 0 0 0-10-2z" fill="#ea4335" />
      <path d="M0-2L-10-2c0 3 1.5 6 3.5 9z" fill="#fbbc04" />
      <circle cy={-2} r={3.8} fill="#fff" />
    </g>
  );
}

function Home() {
  const columns = [62, 151.5, 241, 331];
  return (
    <>
      <defs>
        <linearGradient id="iphone-sky" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#1c3f8f" />
          <stop offset="0.6" stopColor="#4f8fd0" />
          <stop offset="1" stopColor="#f0b48a" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#iphone-sky)" />
      <circle cx={330} cy={640} r={260} fill="#fff" opacity={0.08} />
      <circle cx={60} cy={760} r={240} fill="#fff" opacity={0.08} />

      <rect x={31} y={82} width={152} height={152} rx={24} fill="#3b82d8" />
      <Text x={47} y={112} size={16} weight={600} fill="#fff">
        Lisbon
      </Text>
      <Text x={47} y={154} size={40} weight={300} fill="#fff">
        21°
      </Text>
      <Glyph name="sun" x={58} y={188} color="#ffd84d" stroke={2.3} />
      <Text x={47} y={220} size={13} weight={500} fill="#fff">
        Sunny
      </Text>
      <rect x={210} y={82} width={152} height={152} rx={24} fill="#fff" />
      <Text x={226} y={112} size={13} weight={600} fill="#ff3b30">
        MONDAY
      </Text>
      <Text x={226} y={150} size={38} fill={INK}>
        14
      </Text>
      <Text x={226} y={216} size={13} fill={SOFT}>
        No events today
      </Text>

      <AppIcon x={columns[0]} y={292} fill="#fff" label="Photos">
        {["#f6a623", "#f2d024", "#7cc243", "#37a7c4", "#4a6fd0", "#8b59b8", "#d9517f", "#ee5a35"].map((c, i) => (
          <ellipse key={c} cx={62} cy={279} rx={6.5} ry={11} fill={c} opacity={0.85} transform={`rotate(${i * 45} 62 292)`} />
        ))}
      </AppIcon>
      <AppIcon x={columns[1]} y={292} fill="#d5d6da" label="Camera">
        <Glyph name="camera" x={columns[1]} y={290} size={40} color="#1c1c1e" stroke={2} />
      </AppIcon>
      <AppIcon x={columns[2]} y={292} fill="#1c1c1e" label="Clock">
        <circle cx={241} cy={292} r={24} fill="#fff" />
        <path d="M241 276v16l11 7" fill="none" stroke="#1c1c1e" strokeWidth={3} strokeLinecap="round" />
      </AppIcon>
      <AppIcon x={columns[3]} y={292} fill="#1f8bf5" label="Mail">
        <Glyph name="mail" x={columns[3]} y={292} size={42} color="#fff" />
      </AppIcon>
      <AppIcon x={columns[0]} y={390} fill="#fff" label="Notes">
        <path d="M31 374a15 15 0 0 1 15-15h32a15 15 0 0 1 15 15v4H31z" fill="#ffcc33" />
        <path d="M42 390h40M42 400h40M42 410h24" stroke={LINE} strokeWidth={2} />
      </AppIcon>
      <AppIcon x={columns[1]} y={390} fill="#fff" label="Reminders">
        <path d="M150 376h22M150 390h22M150 404h22" stroke={LINE} strokeWidth={2.5} />
        <circle cx={138} cy={376} r={4.5} fill="#007aff" />
        <circle cx={138} cy={390} r={4.5} fill="#ff3b30" />
        <circle cx={138} cy={404} r={4.5} fill="#ff9500" />
      </AppIcon>
      <AppIcon x={columns[2]} y={390} fill="#8e8e93" label="Settings">
        <Glyph name="gear" x={columns[2]} y={390} size={46} color="#f2f2f7" />
      </AppIcon>
      <Target id="maps" x={300} y={359} w={62} h={62} r={15}>
        <AppIcon x={columns[3]} y={390} fill="#fff" label="Google Maps">
          <MapsIcon x={columns[3]} y={388} />
        </AppIcon>
      </Target>

      <rect x={158} y={700} width={77} height={28} rx={14} fill="#fff" opacity={0.25} />
      <Glyph name="search" x={175} y={714} size={14} color="#fff" stroke={2.5} />
      <Text x={204} y={719} size={13} weight={500} fill="#fff" anchor="middle">
        Search
      </Text>
      <rect x={12} y={744} width={369} height={94} rx={34} fill="#fff" opacity={0.28} />
      <AppIcon x={columns[0]} y={791} fill="#32c759">
        <Glyph name="phone" x={columns[0]} y={791} size={38} color="#fff" stroke={2.2} />
      </AppIcon>
      <AppIcon x={columns[1]} y={791} fill="#1a9bf7">
        <Glyph name="compass" x={columns[1]} y={791} size={50} color="#fff" stroke={1.6} />
      </AppIcon>
      <AppIcon x={columns[2]} y={791} fill="#34c759">
        <Glyph name="chat" x={columns[2]} y={792} size={38} color="#fff" stroke={2.2} />
      </AppIcon>
      <AppIcon x={columns[3]} y={791} fill="#fa2d48">
        <Glyph name="music" x={columns[3]} y={791} size={38} color="#fff" stroke={2.2} />
      </AppIcon>
    </>
  );
}

const Avatar = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill="#7b4fc9" />
    <Text x={x} y={y + r * 0.36} size={r} weight={500} fill="#fff" anchor="middle">
      A
    </Text>
  </>
);

function Maps() {
  return (
    <>
      <Town look="day" />
      <circle cx={196} cy={430} r={26} fill="#4285f4" opacity={0.2} />
      <circle cx={196} cy={430} r={9} fill="#4285f4" stroke="#fff" strokeWidth={3} />
      <rect x={14} y={62} width={365} height={52} rx={26} fill="#fff" stroke="#e1e3e8" />
      <MapsIcon x={42} y={87} />
      <Text x={68} y={94} size={18} fill="#5f6368">
        Search here
      </Text>
      <Glyph name="mic" x={310} y={88} color="#5f6368" />
      <Target id="profile" x={333} y={66} w={44} h={44} r={22} touch={[364, 100]}>
        <Avatar x={355} y={88} r={17} />
      </Target>
      {[
        ["Restaurants", 14, 114],
        ["Coffee", 136, 82],
        ["Shopping", 226, 98],
      ].map(([label, x, w]) => (
        <g key={label}>
          <rect x={Number(x)} y={124} width={Number(w)} height={34} rx={17} fill="#fff" stroke="#e1e3e8" />
          <Text x={Number(x) + Number(w) / 2} y={146} size={14} fill="#3c4043" anchor="middle">
            {String(label)}
          </Text>
        </g>
      ))}
      <rect x={325} y={640} width={54} height={54} rx={16} fill="#0b7a75" />
      <Glyph name="route" x={352} y={667} size={28} color="#fff" />
      <Sheet y={712} fill="#fff" />
      <rect x={178} y={720} width={37} height={4} rx={2} fill={LINE} />
      {(
        [
          ["pin", "Explore", "#0b7a75"],
          ["bookmark", "You", "#5f6368"],
          ["plus", "Contribute", "#5f6368"],
        ] as const
      ).map(([icon, label, color], i) => (
        <g key={label}>
          <Glyph name={icon} x={66 + i * 131} y={758} color={color} />
          <Text x={66 + i * 131} y={788} size={12} weight={500} fill={color} anchor="middle">
            {label}
          </Text>
        </g>
      ))}
    </>
  );
}

function Account() {
  const rows: [GlyphName, string][] = [
    ["user", "Your profile"],
    ["route", "Your Timeline"],
    ["people", "Location sharing"],
    ["cloud", "Offline maps"],
    ["gear", "Settings"],
    ["chat", "Help and feedback"],
  ];
  return (
    <>
      <Sheet y={64} fill="#fff" />
      <Glyph name="close" x={32} y={98} />
      <Text x={W / 2} y={105} size={21} weight={500} fill="#5f6368" anchor="middle">
        Google
      </Text>
      <rect x={14} y={128} width={365} height={122} rx={20} fill="#f1f4f9" />
      <Avatar x={50} y={168} r={21} />
      <Bar x={86} y={154} w={96} h={11} fill="#b8bfcb" />
      <Bar x={86} y={173} w={148} h={9} fill="#d3d9e3" />
      <rect x={86} y={200} width={190} height={34} rx={17} fill="none" stroke="#c3c9d4" />
      <Text x={181} y={222} size={14} weight={500} fill="#3c4043" anchor="middle">
        Google Account
      </Text>
      {rows.map(([icon, title], i) => {
        const y = 268 + i * 60;
        const row = (
          <>
            <Glyph name={icon} x={42} y={y + 30} color="#5f6368" />
            <Text x={78} y={y + 36} size={17} fill="#202124">
              {title}
            </Text>
          </>
        );
        return title === "Your Timeline" ? (
          <Target key={title} id="timeline" x={0} y={y} w={W} h={60}>
            {row}
          </Target>
        ) : (
          <g key={title}>{row}</g>
        );
      })}
    </>
  );
}

function Timeline() {
  return (
    <>
      <Town look="day" />
      <path d="M90 330V205l80-6 6 132H250l10 105" fill="none" stroke="#4285f4" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={90} cy={330} r={9} fill="#fff" stroke="#4285f4" strokeWidth={5} />
      <circle cx={260} cy={436} r={9} fill="#fff" stroke="#4285f4" strokeWidth={5} />
      <rect width={W} height={112} fill="#fff" />
      <Glyph name="back" x={28} y={82} size={26} color="#202124" />
      <Text x={W / 2} y={89} size={18} weight={600} fill="#202124" anchor="middle">
        Timeline
      </Text>
      <Target id="more" x={338} y={60} w={44} h={44} r={22} touch={[366, 98]}>
        <Glyph name="dots" x={360} y={82} size={28} color="#202124" />
      </Target>
      <Sheet y={500} fill="#fff" />
      <rect x={178} y={509} width={37} height={4} rx={2} fill={LINE} />
      <Text x={20} y={546} size={19} weight={600} fill="#202124">
        Today
      </Text>
      <path d="M42 588v136" stroke="#4285f4" strokeWidth={4} />
      {(["home", "route", "bookmark"] as const).map((icon, i) => (
        <g key={icon}>
          <circle cx={42} cy={588 + i * 68} r={16} fill="#4285f4" />
          <Glyph name={icon} x={42} y={588 + i * 68} size={18} color="#fff" stroke={2.2} />
          <Bar x={76} y={576 + i * 68} w={120 + ((i * 47) % 80)} h={11} />
          <Bar x={76} y={595 + i * 68} w={92} h={8} fill="#e8eaef" />
        </g>
      ))}
    </>
  );
}

function Menu() {
  return (
    <>
      <rect x={75} y={112} width={304} height={156} rx={16} fill="#fbfbfd" />
      <Target id="privacy" x={75} y={112} w={304} h={52} top={16} touch={[352, 142]}>
        <Text x={93} y={144} size={16.5} fill={INK}>
          Location and privacy settings
        </Text>
      </Target>
      <path d="M75 164h304M75 216h304" stroke={LINE} strokeWidth={0.8} />
      <Bar x={93} y={185} w={132} h={11} />
      <Bar x={93} y={237} w={168} h={11} />
    </>
  );
}

function Privacy() {
  return (
    <>
      <Page />
      <Glyph name="back" x={28} y={82} size={26} color="#202124" />
      <Text x={W / 2} y={88} size={17} weight={600} fill="#202124" anchor="middle">
        Location and privacy settings
      </Text>
      <Rule y={112} x={0} />
      {[0, 1].map((i) => (
        <g key={i}>
          <Bar x={20} y={138 + i * 74} w={i ? 150 : 190} h={12} />
          <Bar x={20} y={159 + i * 74} w={i ? 250 : 220} h={8} fill="#e8eaef" />
          <Rule y={186 + i * 74} />
        </g>
      ))}
      <Text x={20} y={300} size={14} weight={600} fill="#0b7a75">
        Timeline
      </Text>
      <Target id="export" x={0} y={316} w={W} h={62}>
        <Text x={20} y={353} size={17} fill="#202124">
          Export Timeline data
        </Text>
      </Target>
      <Rule y={378} />
      {[0, 1].map((i) => (
        <g key={i}>
          <Bar x={20} y={402 + i * 62} w={i ? 210 : 176} h={12} />
          <Rule y={440 + i * 62} />
        </g>
      ))}
    </>
  );
}

const Doc = ({ x, y, size = 46 }: { x: number; y: number; size?: number }) => (
  <>
    <rect x={x} y={y} width={size} height={size} rx={size * 0.2} fill="#fff" stroke={LINE} />
    <Glyph name="route" x={x + size / 2} y={y + size / 2} size={size * 0.6} color={BLUE} />
  </>
);

function Share() {
  const apps: [GlyphName, string, string][] = [
    ["wifi", "#1f8bf5", "AirDrop"],
    ["chat", "#34c759", "Messages"],
    ["mail", "#1f8bf5", "Mail"],
    ["note", "#f7b500", "Notes"],
  ];
  return (
    <>
      <Sheet y={404} />
      <Doc x={20} y={422} />
      <Text x={80} y={442} size={16} weight={600}>
        location-history
      </Text>
      <Text x={80} y={461} size={13} fill={SOFT}>
        JSON
      </Text>
      <circle cx={358} cy={445} r={15} fill="#e2e2e7" />
      <Glyph name="close" x={358} y={445} size={17} color="#7c7c80" stroke={2.6} />
      <Rule y={484} x={0} />
      {apps.map(([icon, fill, label], i) => (
        <g key={label}>
          <rect x={24 + i * 92} y={502} width={62} height={62} rx={15} fill={fill} />
          <Glyph name={icon} x={55 + i * 92} y={533} size={36} color="#fff" />
          <Text x={55 + i * 92} y={582} size={12} anchor="middle">
            {label}
          </Text>
        </g>
      ))}
      <Rule y={602} x={0} />
      <rect x={16} y={620} width={361} height={156} rx={14} fill="#fff" />
      <Text x={34} y={652} size={17}>
        Copy
      </Text>
      <Glyph name="copy" x={350} y={646} color={INK} stroke={1.6} />
      <Rule y={672} x={34} to={377} />
      <Target id="files" x={16} y={672} w={361} h={52}>
        <Text x={34} y={704} size={17}>
          Save to Files
        </Text>
        <Glyph name="folder" x={350} y={698} color={INK} stroke={1.6} />
      </Target>
      <Rule y={724} x={34} to={377} />
      <Text x={34} y={756} size={17}>
        Print
      </Text>
      <Glyph name="file" x={350} y={750} color={INK} stroke={1.6} />
    </>
  );
}

const Folder = ({ x, y }: { x: number; y: number }) => (
  <path d={`M${x} ${y + 6}a5 5 0 0 1 5-5h10l5 5h15a5 5 0 0 1 5 5v17a5 5 0 0 1-5 5H${x + 5}a5 5 0 0 1-5-5z`} fill="#6ec1f7" />
);

function Save() {
  return (
    <>
      <Sheet y={64} fill="#fff" />
      <Text x={20} y={104} size={17} fill={BLUE}>
        Cancel
      </Text>
      <Text x={W / 2} y={104} size={17} weight={600} anchor="middle">
        On My iPhone
      </Text>
      <Target id="save" x={318} y={76} w={64} h={44} r={12} touch={[356, 124]}>
        <Text x={373} y={104} size={17} weight={600} fill={BLUE} anchor="end">
          Save
        </Text>
      </Target>
      <Rule y={126} x={0} />
      <rect x={16} y={142} width={361} height={78} rx={14} fill={GROUPED} />
      <Doc x={30} y={158} />
      <Text x={90} y={187} size={17} weight={500}>
        location-history.json
      </Text>
      {["Documents", "Downloads"].map((name, i) => (
        <g key={name}>
          <Folder x={24} y={246 + i * 64} />
          <Text x={82} y={269 + i * 64} size={17}>
            {name}
          </Text>
          <Glyph name="forward" x={362} y={263 + i * 64} size={17} color="#c4c4c8" stroke={2.6} />
          <Rule y={295 + i * 64} x={82} />
        </g>
      ))}
    </>
  );
}

/** Safari, with its address bar at the bottom. */
function Safari({ drawing }: { drawing?: boolean }) {
  return (
    <>
      <Site width={W} top={54} bottom={724} drawing={drawing} />
      <rect y={724} width={W} height={H - 724} fill="#101a3b" />
      <rect x={16} y={734} width={361} height={44} rx={22} fill="#1f2b52" />
      <Glyph name="lock" x={42} y={755} size={17} color="#a3b0d9" />
      <Text x={W / 2} y={762} size={16} fill="#edf1fb" anchor="middle">
        Timeline
      </Text>
      {(["back", "forward", "share", "bookmark", "tabs"] as const).map((name, i) => (
        <Glyph key={name} name={name} x={40 + i * 78} y={802} size={23} color="#a3b0d9" />
      ))}
    </>
  );
}

function Browse() {
  const { target } = useMoment();
  // The upload takes several files, so iOS waits for Open after one is picked.
  const picked = target === "open";
  return (
    <>
      <Sheet y={64} fill="#fff" />
      <Text x={20} y={104} size={17} fill={BLUE}>
        Cancel
      </Text>
      <Text x={W / 2} y={104} size={17} weight={600} anchor="middle">
        Recents
      </Text>
      <Target id="open" x={318} y={76} w={64} h={44} r={12} touch={[356, 124]}>
        <Text x={373} y={104} size={17} weight={600} fill={picked ? BLUE : "#b9b9be"} anchor="end">
          Open
        </Text>
      </Target>
      <Rule y={126} x={0} />
      <Target id="file" x={14} y={142} w={176} h={150} r={14} touch={[160, 208]}>
        <rect x={14} y={142} width={176} height={150} rx={14} fill={picked ? "#dcecff" : "#fff"} />
        <Doc x={67} y={158} size={70} />
        <Text x={102} y={252} size={14} weight={500} anchor="middle">
          location-history
        </Text>
        <Text x={102} y={270} size={12} fill={SOFT} anchor="middle">
          JSON
        </Text>
        {picked && (
          <>
            <circle cx={137} cy={228} r={11} fill={BLUE} stroke="#fff" strokeWidth={2} />
            <Glyph name="check" x={137} y={228} size={15} color="#fff" stroke={3} />
          </>
        )}
      </Target>
      {[
        [203, 142],
        [14, 306],
        [203, 306],
      ].map(([x, y]) => (
        <g key={`${x} ${y}`}>
          <rect x={x + 53} y={y + 16} width={70} height={70} rx={14} fill="#eeeff3" />
          <Bar x={x + 43} y={y + 102} w={90} />
        </g>
      ))}
    </>
  );
}

function Chrome({ color, foot }: { color: string; foot: string }) {
  return (
    <>
      <rect x={134} y={12} width={125} height={36} rx={18} fill="#000" />
      <g className={styles.chrome} fill={color} stroke={color}>
        <text x={66} y={37} fontSize={17} fontWeight={600} textAnchor="middle" stroke="none">
          9:41
        </text>
        <path d="M292 36v-3M297 36v-5.5M302 36v-8M307 36v-10.5" strokeWidth={3} strokeLinecap="round" />
        <path d="M315 28.5a11 11 0 0 1 14 0M318.5 32.5a5.5 5.5 0 0 1 7 0" fill="none" strokeWidth={2.6} strokeLinecap="round" />
        <circle cx={322} cy={36} r={1.6} stroke="none" />
        <rect x={337} y={25} width={25} height={12.5} rx={4} fill="none" strokeWidth={1.2} opacity={0.5} />
        <rect x={339} y={27} width={21} height={8.5} rx={2.4} stroke="none" />
      </g>
      <rect className={styles.chrome} x={129} y={838} width={135} height={5} rx={2.5} fill={foot} />
    </>
  );
}

export const iphone: Device = {
  width: W,
  height: H,
  font: '-apple-system, "SF Pro Text", "Helvetica Neue", system-ui, sans-serif',
  Chrome,
  screens: {
    home: { enter: "fade", bar: "light", Body: Home },
    maps: { enter: "open", bar: "dark", Body: Maps },
    account: { enter: "sheet", bar: "light", foot: "dark", Body: Account },
    timeline: { enter: "push", bar: "dark", Body: Timeline },
    menu: { enter: "pop", bar: "dark", Body: Menu },
    privacy: { enter: "push", bar: "dark", Body: Privacy },
    share: { enter: "sheet", bar: "light", foot: "dark", Body: Share },
    save: { enter: "sheet", bar: "light", foot: "dark", Body: Save },
    site: { enter: "open", bar: "light", Body: Safari },
    browse: { enter: "sheet", bar: "light", foot: "dark", Body: Browse },
    drawing: { enter: "fade", bar: "light", Body: () => <Safari drawing /> },
  },
};
