import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import "./royal.css";
import "./depth3d.css";
import "./vivid.css";
import Orbs from "@/components/Orbs";
import SaveToast from "@/components/SaveToast";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  weight: ["400", "600", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://royalchat.royalmancloud.com"),
  title: "Royal Chat",
  description: "Messaging built for the world. Private, fast, and yours.",
  openGraph: { siteName: "Royal Chat", images: ["/og.png"] },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#070b24" };

// Applies the saved theme (dark by default) before first paint to avoid a flash.
const themeScript = `try{var t=localStorage.getItem('royal-theme');document.documentElement.setAttribute('data-theme',t==='light'?'light':'dark')}catch(e){document.documentElement.setAttribute('data-theme','dark')}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Orbs />
        {children}
        <SaveToast />
      </body>
    </html>
  );
}
