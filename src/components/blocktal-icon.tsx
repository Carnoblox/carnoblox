import coinImg from "@/assets/blocktal.png";
import { cn } from "@/lib/utils";

export function BlocktalIcon({ className }: { className?: string }) {
  return <img src={coinImg} alt="Blocktal" className={cn("h-5 w-5 object-contain inline-block", className)} draggable={false} />;
}
