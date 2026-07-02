import type { Metadata } from "next";
import Providers from "./providers";
import NavBar from "@/components/common/NavBar";

export const metadata: Metadata = {
  title: "Générateur E/S Automate",
  description: "Liste E/S automate — Next.js + MUI",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0 }}>
        <Providers>
          <NavBar />
          {children}
        </Providers>
      </body>
    </html>
  );
}
