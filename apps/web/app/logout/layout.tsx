// apps/web/app/Layout/layout.tsx (or your main layout)
import { AlertProvider } from '@/contexts/AlertContext';
import { AlertContainer } from '@/components/alerts/AlertContainer';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AlertProvider>
      <html lang="en">
        <body>
          {children}
          <AlertContainer />
        </body>
      </html>
    </AlertProvider>
  );
}