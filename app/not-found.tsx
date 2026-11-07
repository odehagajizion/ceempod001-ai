import Link from 'next/link';
import styles from './(auth)/auth.module.css';

export default function NotFound() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <div>
          <h1>Page not found</h1>
          <p>This page does not exist.</p>
          <p><Link href="/">Back to the Ceempod home page</Link></p>
        </div>
      </main>
    </div>
  );
}
