import { ArrowLeft } from "@phosphor-icons/react/ssr";
import Image from "next/image";
import Link from "next/link";

export function PolicyHead() {
  return (
    <header className="policy-head">
      <Link prefetch={false} className="app-brand" href="/">
        <Image
          src="/brand/access/ubb-shield-header.webp"
          alt=""
          aria-hidden="true"
          width={84}
          height={129}
          unoptimized
          priority
        />
        <strong>Centro de Estudio UBB</strong>
      </Link>
      <Link prefetch={false} className="policy-back" href="/">
        <ArrowLeft size={16} weight="bold" aria-hidden="true" />
        Volver al portal
      </Link>
    </header>
  );
}
