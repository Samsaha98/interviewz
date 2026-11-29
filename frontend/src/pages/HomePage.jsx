import { SignInButton } from "@clerk/react";
import {
  ArrowRightIcon,
  CodeIcon,
  MessageSquareIcon,
  MicIcon,
  PlayIcon,
  TerminalIcon,
  VideoIcon,
} from "lucide-react";
import Logo from "../components/Logo";

const features = [
  {
    icon: VideoIcon,
    title: "Video and audio built in",
    text: "Interviewer and candidate see and hear each other in the same tab. No meeting links to pass around.",
  },
  {
    icon: CodeIcon,
    title: "A real code editor",
    text: "Monaco, the editor behind VS Code, with syntax highlighting for JavaScript, Python and Java.",
  },
  {
    icon: TerminalIcon,
    title: "Run code instantly",
    text: "Execute the solution against the problem's test cases and read the output right below the editor.",
  },
  {
    icon: MessageSquareIcon,
    title: "Side chat",
    text: "Share a hint, a link or a snippet without interrupting the person who's talking.",
  },
];

const steps = [
  { n: "01", title: "Create a room", text: "Pick a problem from the library. The room is ready in a second." },
  { n: "02", title: "Share the link", text: "The candidate opens it and joins. Each room holds two people." },
  { n: "03", title: "Interview", text: "Talk it through, write code, run it. End the session when you're done." },
];

function EditorPreview() {
  return (
    <div className="surface overflow-hidden shadow-2xl shadow-black/40">
      {/* window bar */}
      <div className="flex items-center justify-between border-b border-base-300 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-base-300" />
          <span className="size-2.5 rounded-full bg-base-300" />
          <span className="size-2.5 rounded-full bg-base-300" />
        </div>
        <span className="font-mono text-xs muted">two-sum.js</span>
        <span className="pill pill-easy">Easy</span>
      </div>

      <div className="grid sm:grid-cols-[1fr_160px]">
        {/* code */}
        <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-6 text-base-content/80 sm:text-[13px]">
          <code>
            <span className="text-base-content/30">1 </span>
            <span className="text-[#c792ea]">function</span> <span className="text-[#82aaff]">twoSum</span>(nums, target) {"{"}
            {"\n"}
            <span className="text-base-content/30">2 </span>  <span className="text-[#c792ea]">const</span> seen = <span className="text-[#c792ea]">new</span> <span className="text-[#ffcb6b]">Map</span>();
            {"\n"}
            <span className="text-base-content/30">3 </span>  <span className="text-[#c792ea]">for</span> (<span className="text-[#c792ea]">let</span> i = <span className="text-[#f78c6c]">0</span>; i {"<"} nums.length; i++) {"{"}
            {"\n"}
            <span className="text-base-content/30">4 </span>    <span className="text-[#c792ea]">const</span> need = target - nums[i];
            {"\n"}
            <span className="text-base-content/30">5 </span>    <span className="text-[#c792ea]">if</span> (seen.<span className="text-[#82aaff]">has</span>(need)) <span className="text-[#c792ea]">return</span> [seen.<span className="text-[#82aaff]">get</span>(need), i];
            {"\n"}
            <span className="text-base-content/30">6 </span>    seen.<span className="text-[#82aaff]">set</span>(nums[i], i);
            {"\n"}
            <span className="text-base-content/30">7 </span>  {"}"}
            {"\n"}
            <span className="text-base-content/30">8 </span>{"}"}
          </code>
        </pre>

        {/* participants */}
        <div className="hidden flex-col gap-2 border-l border-base-300 p-3 sm:flex">
          {["Interviewer", "Candidate"].map((who, i) => (
            <div
              key={who}
              className="relative flex aspect-[4/3] items-end rounded-md bg-base-200 p-2"
            >
              <span className="absolute inset-0 m-auto flex size-9 items-center justify-center rounded-full bg-base-300 text-xs font-semibold text-base-content/70">
                {i === 0 ? "AK" : "RS"}
              </span>
              <span className="relative flex items-center gap-1 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white/80">
                <MicIcon className="size-2.5" /> {who}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* output */}
      <div className="border-t border-base-300 bg-base-200/60 px-4 py-3 font-mono text-xs">
        <div className="mb-1 flex items-center gap-2 muted">
          <PlayIcon className="size-3" /> Output
        </div>
        <div className="text-success">[ 0, 1 ]  [ 1, 2 ]  [ 0, 1 ]</div>
      </div>
    </div>
  );
}

function HomePage() {
  return (
    <div className="min-h-screen bg-base-200">
      {/* NAV */}
      <header className="sticky top-0 z-40 border-b border-base-300 bg-base-200/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <SignInButton mode="modal">
              <button className="btn btn-ghost btn-sm hidden font-medium sm:inline-flex">Sign in</button>
            </SignInButton>
            <SignInButton mode="modal">
              <button className="btn btn-primary btn-sm font-medium">Get started</button>
            </SignInButton>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-24">
        <div>
          <p className="eyebrow mb-4">Technical interviews</p>
          <h1 className="text-[2.25rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.25rem]">
            Run coding interviews in one shared room.
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed muted sm:text-lg">
            InterviewZ puts the problem, a live code editor, a video call and chat side by side, so
            you can focus on how the candidate thinks instead of juggling tabs.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <SignInButton mode="modal">
              <button className="btn btn-primary w-full font-medium sm:w-auto">
                Start an interview
                <ArrowRightIcon className="size-4" />
              </button>
            </SignInButton>
            <a href="#how-it-works" className="btn btn-outline w-full border-base-300 font-medium sm:w-auto">
              How it works
            </a>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm muted">
            <li>JavaScript, Python, Java</li>
            <li>1-on-1 rooms</li>
            <li>Free to use</li>
          </ul>
        </div>

        <EditorPreview />
      </section>

      {/* FEATURES */}
      <section className="border-t border-base-300 bg-base-100/40">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Everything an interview needs, nothing it doesn't
            </h2>
            <p className="mt-3 muted">
              Built for the 45 minutes where you need to evaluate how someone writes code.
            </p>
          </div>

          <div className="mt-10 grid gap-px overflow-hidden rounded-box border border-base-300 bg-base-300 sm:grid-cols-2">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="bg-base-100 p-6">
                <Icon className="size-5 text-primary" />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-16 sm:px-6 lg:py-20">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {steps.map((s) => (
            <li key={s.n} className="border-t border-base-300 pt-5">
              <span className="font-mono text-sm text-primary">{s.n}</span>
              <h3 className="mt-2 font-semibold">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed muted">{s.text}</p>
            </li>
          ))}
        </ol>

        <div className="surface mt-14 flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h3 className="text-lg font-semibold">Ready for your next interview?</h3>
            <p className="mt-1 text-sm muted">Create a free account and open your first room.</p>
          </div>
          <SignInButton mode="modal">
            <button className="btn btn-primary font-medium">
              Get started
              <ArrowRightIcon className="size-4" />
            </button>
          </SignInButton>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-base-300">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm muted sm:flex-row sm:px-6">
          <span className="font-mono">{"</>"} InterviewZ</span>
          <span>© {new Date().getFullYear()} InterviewZ</span>
        </div>
      </footer>
    </div>
  );
}

export default HomePage;
