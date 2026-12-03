"use client";

/**
 * Embed full-bleed do gabinete Rubi no modo online (`#/online/{token}`).
 * O build estático vive em /rubi/ (publicado junto com o OperaRoute).
 */
export function RubiOnlineEmbed({ token }: { token: string }) {
  const src = `/rubi/index.html#/online/${encodeURIComponent(token)}`;

  return (
    <main className="fixed inset-0 bg-black">
      <iframe
        title="Rubi Online"
        src={src}
        className="h-full w-full border-0"
        allow="autoplay; fullscreen; clipboard-write"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </main>
  );
}
