import styles from "./BlobBackground.module.css";

// Static backdrop of the app screens (Inicio, Editor): the edit background
// with three big blurred blobs that the glass panels frost over.
export function BlobBackground() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <span className={styles.blob} style={{ left: -200, top: -200, width: 800, height: 800 }} />
      <span className={styles.blob} style={{ left: "62%", top: 300, width: 800, height: 800 }} />
      <span className={styles.blob} style={{ left: "21%", top: 900, width: 700, height: 700 }} />
    </div>
  );
}
