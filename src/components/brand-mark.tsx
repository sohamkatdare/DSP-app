import Image from 'next/image';

export function BrandMark() {
  return (
    <Image className="brand-mark" src="/panda-logo.png" alt="" width={48} height={48} priority />
  );
}
