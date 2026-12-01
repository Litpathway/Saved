"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { LogoImage } from "./ui";

export function ReferenceHeader() {
  const [menu, setMenu] = useState(false);
  const pathname = usePathname();
  return <><div className="rh-top"><div className="rh-wrap">China to Nigeria shipping <span>Yiwu · Guangzhou · Lagos</span></div></div>
    <header className="rh-header"><div className="rh-wrap rh-nav">
      <Link href="/" className="rh-brand"><LogoImage/><span>SAVELANDED<small>IMPORT & EXPORT CO. LTD</small></span></Link>
      <button className="rh-menu" aria-label={menu ? "Close menu" : "Open menu"} aria-controls="rh-main-nav" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>
      <nav id="rh-main-nav" className={menu ? "rh-links is-open" : "rh-links"} aria-label="Main navigation">
        <Link href="/" aria-current={pathname === "/" ? "page" : undefined} onClick={() => setMenu(false)}>Home</Link><Link href="/about" aria-current={pathname === "/about" ? "page" : undefined} onClick={() => setMenu(false)}>About</Link><Link href="/shipping" aria-current={pathname === "/shipping" ? "page" : undefined} onClick={() => setMenu(false)}>Shipping</Link><Link href="/quote" aria-current={pathname === "/quote" ? "page" : undefined} onClick={() => setMenu(false)}>CBM calculator</Link><Link href="/gallery" aria-current={pathname === "/gallery" ? "page" : undefined} onClick={() => setMenu(false)}>Gallery</Link><Link href="/contact" aria-current={pathname === "/contact" ? "page" : undefined} onClick={() => setMenu(false)}>Contact</Link><Link href="/track" aria-current={pathname === "/track" ? "page" : undefined} onClick={() => setMenu(false)}>Track cargo</Link><Link href="/admin" aria-current={pathname === "/admin" || pathname.startsWith("/admin/") ? "page" : undefined} onClick={() => setMenu(false)}>Admin</Link>
      </nav><Link className="rh-button rh-nav-cta" href="/quote">Request a quote <ArrowRight size={16}/></Link>
    </div></header></>;
}
