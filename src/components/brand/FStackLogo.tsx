import Image from "next/image";

type FStackLogoProps = {
  variant: "sidebar" | "document";
};

export function FStackLogo({ variant }: FStackLogoProps) {
  return (
    <span className={`fstack-logo fstack-logo--${variant}`}>
      <Image
        alt="F-STACK Pro Detailing"
        className="fstack-logo__image"
        height={98}
        priority
        src="/fstack.logo.png"
        width={258}
      />
    </span>
  );
}
