'use client';

import {useState} from 'react';
import {UserRound} from 'lucide-react';

type Props = {src?: string | null; className: string; language: 'bn' | 'en'};

/** Keep the approved photo slot without substituting another passenger's image. */
export default function PaymentPassengerPhoto(props: Props) {
  return <PassengerPhoto key={props.src || 'missing'} {...props}/>;
}

function PassengerPhoto({src, className, language}: Props) {
  const [failed, setFailed] = useState(false);
  const label = language === 'bn' ? 'যাত্রীর ছবি' : 'Passenger photo';
  if (!src || failed) return <UserRound className={className} role="img" aria-label={language === 'bn' ? 'যাত্রীর ছবি পাওয়া যায়নি' : 'Passenger photo unavailable'}/>;
  // The photo is an authenticated endpoint or a token-authorized local blob.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={src} alt={label} referrerPolicy="no-referrer" onError={() => setFailed(true)}/>;
}
