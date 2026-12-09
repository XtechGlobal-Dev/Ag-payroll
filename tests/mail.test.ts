/**
 * Outgoing email: which service the settings choose, and the invite email (server/mail/mail-core.ts,
 * invite-email.ts). The sending itself (mail.ts) needs a network and is not run here.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inviteEmail } from "../server/mail/invite-email";
import { chooseMail, escapeHtml, maskEmail, oneLine, parseFrom } from "../server/mail/mail-core";

const FROM = "Accountant Genie <no-reply@example.com.au>";

describe("chooseMail", () => {
  it("sends nothing without a sender, whatever else is set", () => {
    assert.equal(chooseMail({}).name, "console");
    assert.equal(chooseMail({ SMTP_HOST: "smtp.example.com", SENDGRID_API_KEY: "k", RESEND_API_KEY: "k" }).name, "console");
    assert.equal(chooseMail({ MAIL_FROM: "  " , SMTP_HOST: "smtp.example.com" }).name, "console");
  });

  it("sends nothing with a sender but no service", () => {
    const c = chooseMail({ MAIL_FROM: FROM });
    assert.equal(c.name, "console");
    assert.ok(c.name === "console" && c.why.includes("SMTP_HOST"));
  });

  it("uses SMTP when a host is set, with the port deciding TLS", () => {
    assert.deepEqual(chooseMail({ MAIL_FROM: FROM, SMTP_HOST: " smtp.example.com ", SMTP_USER: "u", SMTP_PASS: "p w" }), {
      name: "smtp",
      host: "smtp.example.com",
      port: 587,
      secure: false,
      user: "u",
      pass: "p w",
      from: FROM,
    });
    const tls = chooseMail({ MAIL_FROM: FROM, SMTP_HOST: "smtp.example.com", SMTP_PORT: "465" });
    assert.ok(tls.name === "smtp" && tls.port === 465 && tls.secure === true && tls.user === undefined);
    const forced = chooseMail({ MAIL_FROM: FROM, SMTP_HOST: "smtp.example.com", SMTP_PORT: "465", SMTP_SECURE: "false" });
    assert.ok(forced.name === "smtp" && forced.secure === false);
    const on = chooseMail({ MAIL_FROM: FROM, SMTP_HOST: "smtp.example.com", SMTP_PORT: "2525", SMTP_SECURE: "1" });
    assert.ok(on.name === "smtp" && on.port === 2525 && on.secure === true);
    const junk = chooseMail({ MAIL_FROM: FROM, SMTP_HOST: "smtp.example.com", SMTP_PORT: "abc" });
    assert.ok(junk.name === "smtp" && junk.port === 587);
  });

  it("drops a user name with no password, and a password with no user name", () => {
    const c = chooseMail({ MAIL_FROM: FROM, SMTP_HOST: "relay.example.com", SMTP_USER: "u" });
    assert.ok(c.name === "smtp" && c.user === undefined && c.pass === undefined);
  });

  it("takes the first service set: SendGrid, then SMTP, then Resend", () => {
    const all = { MAIL_FROM: FROM, SENDGRID_API_KEY: "sg", SMTP_HOST: "smtp.example.com", RESEND_API_KEY: "re" };
    assert.equal(chooseMail(all).name, "sendgrid");
    assert.equal(chooseMail({ ...all, SENDGRID_API_KEY: "" }).name, "smtp");
    assert.deepEqual(chooseMail({ MAIL_FROM: FROM, RESEND_API_KEY: " re " }), { name: "resend", apiKey: "re", from: FROM });
  });

  it("MAIL_PROVIDER names one, and never falls back to another", () => {
    const all = { MAIL_FROM: FROM, SENDGRID_API_KEY: "sg", SMTP_HOST: "smtp.example.com", RESEND_API_KEY: "re" };
    assert.equal(chooseMail({ ...all, MAIL_PROVIDER: "smtp" }).name, "smtp");
    assert.equal(chooseMail({ ...all, MAIL_PROVIDER: " Resend " }).name, "resend");
    assert.equal(chooseMail({ ...all, MAIL_PROVIDER: "sendgrid" }).name, "sendgrid");
    assert.equal(chooseMail({ MAIL_FROM: FROM, SMTP_HOST: "smtp.example.com", MAIL_PROVIDER: "sendgrid" }).name, "console");
    assert.equal(chooseMail({ MAIL_FROM: FROM, RESEND_API_KEY: "re", MAIL_PROVIDER: "smtp" }).name, "console");
    assert.equal(chooseMail({ MAIL_FROM: FROM, SMTP_HOST: "smtp.example.com", MAIL_PROVIDER: "resend" }).name, "console");
    assert.equal(chooseMail({ ...all, MAIL_PROVIDER: "pigeon" }).name, "console");
  });
});

describe("mail helpers", () => {
  it("reads a sender with or without a display name", () => {
    assert.deepEqual(parseFrom(FROM), { email: "no-reply@example.com.au", name: "Accountant Genie" });
    assert.deepEqual(parseFrom('"Payroll" <p@example.com>'), { email: "p@example.com", name: "Payroll" });
    assert.deepEqual(parseFrom(" p@example.com "), { email: "p@example.com" });
  });

  it("masks an address for the log", () => {
    assert.equal(maskEmail("odette@example.com"), "o***@example.com");
  });

  it("keeps a subject on one line", () => {
    assert.equal(oneLine("Your details\r\nBcc: x@example.com"), "Your details Bcc: x@example.com");
    assert.equal(oneLine("  a \t b  "), "a b");
  });

  it("escapes HTML", () => {
    assert.equal(escapeHtml(`<a href="x">Tom & Jerry's</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;");
  });
});

describe("inviteEmail", () => {
  const url = "https://payroll.example.com/onboard/c1/inv1/3q2-7wEx4mpleS3cretK3y";
  const base = { to: "og@example.com", first: "Odette", business: "Harbour Cafe Pty Ltd", due: "2026-12-20", url };

  it("names the business, the day and the link, in text and in HTML", () => {
    const m = inviteEmail(base);
    assert.equal(m.to, "og@example.com");
    assert.equal(m.subject, "Your details for Harbour Cafe Pty Ltd");
    assert.ok(m.text.startsWith("Hi Odette,"));
    assert.ok(m.text.includes("by 20 Dec 2026"));
    assert.ok(m.text.split("\n").includes(url), "the link is on a line of its own");
    assert.ok(m.html?.includes(`href="${url}"`));
    assert.ok(m.html?.includes("20 Dec 2026"));
    assert.equal(m.replyTo, undefined);
    assert.ok(m.text.includes("Questions? Ask Harbour Cafe Pty Ltd directly."));
  });

  it("points questions and replies at the contact person when there is one", () => {
    const m = inviteEmail({ ...base, contact: { name: "Sam Lee", email: "sam@example.com", phone: "02 9000 0000" } });
    assert.ok(m.text.includes("Questions? Ask Sam Lee at sam@example.com or 02 9000 0000."));
    assert.equal(m.replyTo, "sam@example.com");
    const phoneOnly = inviteEmail({ ...base, contact: { name: "Sam Lee", email: "", phone: "02 9000 0000" } });
    assert.ok(phoneOnly.text.includes("Ask Sam Lee at 02 9000 0000."));
    assert.equal(phoneOnly.replyTo, undefined);
    const nameOnly = inviteEmail({ ...base, contact: { name: "Sam Lee", email: "", phone: "" } });
    assert.ok(nameOnly.text.includes("Ask Harbour Cafe Pty Ltd directly."));
  });

  it("escapes what the firm typed, and keeps the subject on one line", () => {
    const m = inviteEmail({ ...base, first: "<b>Od</b>", business: 'Tom & "Jerry" <script>\r\nBcc: x@example.com' });
    assert.ok(!m.subject.includes("\n") && !m.subject.includes("\r"));
    assert.ok(!m.html?.includes("<script>"));
    assert.ok(!m.html?.includes("<b>Od</b>"));
    assert.ok(m.html?.includes("Tom &amp; &quot;Jerry&quot; &lt;script&gt;"));
  });

  it("carries nothing about them but their first name", () => {
    const m = inviteEmail(base);
    for (const part of [m.text, m.html ?? "", m.subject]) assert.ok(!part.includes("Garrison"));
  });
});
