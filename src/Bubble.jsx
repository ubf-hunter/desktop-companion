// Bulle de dialogue au-dessus du personnage. La classe `interactive` indique
// à la détection de survol que la souris doit pouvoir cliquer ici.
export default function Bubble({ text, bottom, shift = 0, doneLabel = 'Fait', onDone, onLater }) {
  return (
    <div className="bubble interactive" style={{ bottom, '--shift': `${shift}px` }} role="dialog" aria-live="polite">
      <p>{text}</p>
      {(onDone || onLater) && (
        <div className="actions">
          {onLater && (
            <button type="button" className="later" onClick={onLater}>
              Plus tard
            </button>
          )}
          {onDone && (
            <button type="button" className="done" onClick={onDone}>
              {doneLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
