import { Marco } from "@/components/Marco";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Marco nombre={process.env.NEXT_PUBLIC_APP_NAME || "Control Financiero"}>{children}</Marco>;
}
