import Link from "next/link";
import { ArrowUpRightIcon } from "@/components/ui/icons";

/** Card title row with an optional "View all" style link on the right. */
export function CardHead({ title, icon, href, linkLabel = "View all", extra }: { title: string; icon?: React.ReactNode; href?: string; linkLabel?: string; extra?: React.ReactNode }) {
  return (
    <div className="dcard-head">
      <h2>
        {icon}
        {title}
      </h2>
      {extra}
      {href && (
        <Link href={href} className="dcard-link">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}

/** Stat tile: label, arrow link, big value, small note and an optional mini chart. */
export function StatTile({ label, value, note, href, chart, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; href?: string; chart?: React.ReactNode; tone?: "up" | "down" }) {
  return (
    <section className="dcard stat">
      <div className="stat-top">
        <h3>{label}</h3>
        {href && (
          <Link href={href} className="stat-go" aria-label={`Open ${label}`}>
            <ArrowUpRightIcon />
          </Link>
        )}
      </div>
      <div className="stat-body">
        <div>
          <div className="stat-v num">
            {value}
            {tone && <span className={`stat-arrow ${tone}`} aria-hidden="true">{tone === "up" ? "↑" : "↓"}</span>}
          </div>
          {note && <div className="stat-note">{note}</div>}
        </div>
        {chart}
      </div>
    </section>
  );
}

/** "$4,567" with the cents smaller, like the hero figure in the design. */
export function BigMoney({ value }: { value: number }) {
  const [whole, cents] = Math.abs(value).toFixed(2).split(".");
  return (
    <span className="bigmoney num">
      {value < 0 ? "−" : ""}${Number(whole).toLocaleString("en-AU")}
      <small>.{cents}</small>
    </span>
  );
}
