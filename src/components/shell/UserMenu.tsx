"use client";

import { useEffect, useRef } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import type { MenuUser } from "./menu-user";
import { announceSessionChange } from "./SessionWatch";

export type { MenuUser } from "./menu-user";

const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/** Signs out of Payroll and of Accountant Genie (POST /auth/logout). */
export function LogoutButton({ className = "user-menu-item" }: { className?: string }) {
  return (
    <form action="/auth/logout" method="post" onSubmit={() => announceSessionChange()}>
      <button type="submit" className={className}>
        Sign out
      </button>
    </form>
  );
}

/**
 * Avatar, name and firm at the foot of the side bar; opens a small menu upwards. It closes when you
 * click or tab outside it, press Escape, or pick an item. The account itself
 * (password, profile) lives in Accountant Genie.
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
          <small>{user.org ?? user.roleLabel}</small>
        </span>
        <span className="user-chev">
          <ChevronDownIcon />
        </span>
      </summary>
      <div className="user-menu-pop" role="menu">
        <div className="user-menu-who">
          <b>{user.name}</b>
          <span>{user.email}</span>
          <span className="badge badge-blue">{user.roleLabel}</span>
          {user.readOnly && <span className="badge badge-amber">View only</span>}
          {user.impersonated && <span className="badge badge-amber">Signed in by Accountant Genie support</span>}
          {user.org && <span>{user.org}</span>}
        </div>
        {AG_URL && (
          <a href={`${AG_URL}/settings`} className="user-menu-item" role="menuitem">
            Accountant Genie account
          </a>
        )}
        <LogoutButton />
      </div>
    </details>
  );
}
