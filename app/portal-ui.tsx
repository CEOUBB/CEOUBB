"use client";

import { Suspense, useEffect, useState, useSyncExternalStore, ViewTransition } from "react";
import Image from "next/image";
import { cachedPhoto, initials, rememberPhoto } from "../lib/portal-utils";

const noopSubscribe = () => () => undefined;

function useGooglePhoto(email: string, enabled: boolean) {
  const [livePhoto, setLivePhoto] = useState<string | null>(null);
  const [droppedUrl, setDroppedUrl] = useState<string | null>(null);
  const cached = useSyncExternalStore(
    noopSubscribe,
    () => (enabled ? cachedPhoto(email) : null),
    () => null
  );

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let unsubscribe: (() => void) | undefined;
    void import("../lib/firebase-client").then(({ watchGooglePhoto }) => {
      if (!alive) return;
      unsubscribe = watchGooglePhoto((url) => {
        if (!alive) return;

        if (url) rememberPhoto(email, url);
        setLivePhoto(url ?? cachedPhoto(email));
      });
    });

    return () => {
      alive = false;
      unsubscribe?.();
    };
  }, [email, enabled]);

  const candidate = livePhoto ?? cached;
  const photo = candidate && droppedUrl === candidate ? null : candidate;
  return [photo, () => setDroppedUrl(candidate)] as const;
}

/*
  Precedencia del avatar: foto propia, foto de Google, iniciales. Restablecer
  la foto por defecto vacía `photoUrl` en la base en vez de copiar la URL de
  Google, que puede rotar y quedaría congelada.
*/
// Implements: REQ-CFG-02, REQ-CFG-03
export function Avatar({
  email,
  name,
  photoUrl,
  large = false,
}: {
  email: string;
  name: string;
  photoUrl?: string | null;
  large?: boolean;
}) {
  const [googlePhoto, dropPhoto] = useGooglePhoto(email, !photoUrl);
  const photo = photoUrl || googlePhoto;
  const size = large ? 44 : 32;
  return (
    <span className={large ? "avatar large" : "avatar"}>
      {photo ? (
        <Image
          alt=""
          src={photo}
          width={size}
          height={size}
          unoptimized
          onError={dropPhoto}
          referrerPolicy="no-referrer"
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}

const SCREEN_ENTER = {
  "tab-forward": "tab-enter-forward",
  "tab-back": "tab-enter-back",
  default: "screen-enter",
};
const DEFERRED_UPDATE = {
  "tab-forward": "none",
  "tab-back": "none",
  default: "reveal",
};
const SCREEN_EXIT = {
  "tab-forward": "tab-exit-forward",
  "tab-back": "tab-exit-back",
  default: "screen-exit",
};

// Implements: REQ-SKEL-VT-01, REQ-MOTION-02
export function Screen({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition default="none" enter={SCREEN_ENTER} exit={SCREEN_EXIT}>
      {children}
    </ViewTransition>
  );
}

// Implements: REQ-MOTION-03
export function Deferred({
  fallback,
  children,
}: {
  fallback: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <ViewTransition default="none" update={DEFERRED_UPDATE}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </ViewTransition>
  );
}
