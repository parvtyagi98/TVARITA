import { useState } from 'react';
import { Store, UtensilsCrossed } from 'lucide-react';
import type { Shop } from '../types';

interface ShopImageProps {
  shop: Shop;
  className?: string;
}

export function ShopImage({ shop, className = '' }: ShopImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F2F2EE] to-[#E7E7E0] text-[#57534E] ${className}`}
        role="img"
        aria-label={shop.name}
      >
        {shop.category === 'Tiffin Center' ? (
          <UtensilsCrossed className="h-8 w-8 text-[#0F5132]" aria-hidden="true" />
        ) : (
          <Store className="h-8 w-8 text-[#0F5132]" aria-hidden="true" />
        )}
        <span className="mt-2 text-xs font-medium text-[#18181B]">{shop.name}</span>
      </div>
    );
  }

  return (
    <img
      src={shop.imageUrl}
      alt={`${shop.name} — ${shop.tagline}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
