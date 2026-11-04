/** The boot screen's parts, styled by the inline rules in index.html. `intro/shared/bootArt.ts` draws the same. */
export function BootMark() {
  return (
    <div className="boot-mark" role="img" aria-label="Pepol OS">
      <div className="boot-piece boot-piece-fruit" />
      <div className="boot-piece boot-piece-name" />
      <div className="boot-piece boot-piece-sinhala" />
    </div>
  );
}

export function BootChase() {
  return (
    <div className="boot-chase" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}
