// A picture of the real app on a phone (made from the app itself with sample data: public/art/app/*.webp, 780 × 1560).
export function AppShot({ name, alt, className = "", eager = false }: { name: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-[2.2rem] border-[7px] border-[#10182f] bg-[#10182f] shadow-float ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/art/app/${name}.webp`} alt={alt} width={780} height={1560} loading={eager ? "eager" : "lazy"} className="block h-auto w-full rounded-[1.75rem]" />
    </div>
  );
}
