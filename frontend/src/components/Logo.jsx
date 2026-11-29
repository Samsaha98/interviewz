import { Link } from "react-router";

export function LogoMark({ className = "size-8" }) {
  return (
    <span
      className={`${className} inline-flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-content`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="size-[70%]" fill="none">
        <path
          d="M11.5 10.5 6.5 16l5 5.5M20.5 10.5l5 5.5-5 5.5M17.8 8.5l-3.6 15"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function Logo({ to = "/" }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 rounded-md" aria-label="InterviewZ home">
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">
        Interview<span className="text-primary">Z</span>
      </span>
    </Link>
  );
}

export default Logo;
