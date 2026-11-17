import type {Viewport} from 'next';

// Let Android Chrome resize the chat layout when the software keyboard opens.
// Session and management permissions are still checked by the parent layout.
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',interactiveWidget:'resizes-content'};
export default function ChatLayout({children}:{children:React.ReactNode}){return children;}
