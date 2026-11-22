import type {ReactNode} from 'react';

/** Presentation only: management pages read in natural letter case (see globals.css [data-natural-case]).
 *  display:contents keeps this wrapper out of every page's layout. */
export default function ManagementLayout({children}:{children:ReactNode}) {
 return <div data-natural-case style={{display:'contents'}}>{children}</div>;
}
