"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ROLE_LABEL, type Role } from "@server/auth/constants";
import { logoutAction } from "@/app/(auth)/actions";
import { ChevronDownIcon } from "@/components/ui/icons";

export interface MenuUser {
  name: string;
  email: string;
  role: Role;
  /** Firm (CA) or company name shown under the user's name. */
  org: string | null;
}

export function LogoutButton({ className = "user-menu-item" }: { className?: string }) {
  return (
    <form action={logoutAction}>
      <button type="submit" className={className}>
        Sign out
      </button>
    </form>
  );
}

/**
 * Avatar, name and role in the top bar; opens a small menu. It closes when you
 * click or tab outside it, press Escape, or pick an item.
 */
export function UserMenu({ user }: { user: MenuUser }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = () => {
      if (ref.current?.open) ref.current.open = false;
    };
    const onOutside = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        close();
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <details ref={ref} className="user user-menu">
      <summary>
        <i>{user.name.trim().charAt(0).toUpperCase() || "?"}</i>
        <span className="user-name">
          <b>{user.name}</b>
          <small>{user.org ?? ROLE_LABEL[user.role]}</small>
        </span>
        <span className="user-chev">
          <ChevronDownIcon />
        </span>
      </summary>
      <div className="user-menu-pop" role="menu">
        <div className="user-menu-who">
          <b>{user.name}</b>
          <span>{user.email}</span>
          <span className="badge badge-blue">{ROLE_LABEL[user.role]}</span>
          {user.org && <span>{user.org}</span>}
        </div>
        <Link
          href="/change-password"
          className="user-menu-item"
          role="menuitem"
          onClick={() => {
            if (ref.current) ref.current.open = false;
          }}
        >
          Change password
        </Link>
        <LogoutButton />
      </div>
    </details>
  );
}
