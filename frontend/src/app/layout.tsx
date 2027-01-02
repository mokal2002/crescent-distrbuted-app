import type { Metadata } from "next";
import { Archivo, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { LocationProvider } from "@/components/location/location-context";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "Crescent — On-Demand Services",
    template: "%s | Crescent",
  },
  description:
    "Trusted service platform connecting verified providers with customers who need them. Book home, auto, electrical, plumbing, and personal services online.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${archivo.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen flex flex-col antialiased selection:bg-primary/20 selection:text-primary">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <LocationProvider>
            {children}
            <Toaster
              richColors
              position="bottom-center"
              offset={{ bottom: 24 }}
              mobileOffset={{
                bottom: "calc(4.75rem + env(safe-area-inset-bottom))",
                left: 16,
                right: 16,
              }}
            />
          </LocationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
