import { NavLink } from "react-router";
import { BookOpenIcon, LayoutGridIcon } from "lucide-react";
import { UserButton } from "@clerk/react";
import Logo from "./Logo";

const links = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutGridIcon },
  { to: "/problems", label: "Problems", icon: BookOpenIcon },
];

function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-base-300 bg-base-200/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo to="/dashboard" />

        <nav className="flex items-center gap-1">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors sm:px-3 ${
                  isActive
                    ? "bg-base-300 text-base-content"
                    : "text-base-content/60 hover:bg-base-300/60 hover:text-base-content"
                }`
              }
              aria-label={label}
            >
              <Icon className="size-4" />
              <span className="hidden sm:inline">{label}</span>
            </NavLink>
          ))}

          <div className="ml-2 flex items-center border-l border-base-300 pl-3">
            <UserButton />
          </div>
        </nav>
      </div>
    </header>
  );
}
export default Navbar;
