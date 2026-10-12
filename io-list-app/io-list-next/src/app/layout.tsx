import type { Metadata } from "next";
import Providers from "./providers";
import NavBar from "@/components/common/NavBar";

export const metadata: Metadata = {
  title: "Générateur E/S Automate",
  description: "Liste E/S automate — Next.js + MUI",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning : certaines extensions de navigateur (ex. data-clgcassist)
    // injectent des attributs sur <html>/<body> avant l'hydratation React → évite le faux mismatch.
    <html lang="fr" suppressHydrationWarning>
      <body style={{ margin: 0 }} suppressHydrationWarning>
        <Providers>
          <NavBar />
          {children}
        </Providers>
      </body>
    </html>
  );
}
