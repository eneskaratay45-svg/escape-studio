import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'Escape Studio · Simülasyon stüdyosu',description:'Müziğinizden fizik tabanlı dikey videolar oluşturun.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="tr"><body>{children}</body></html>}

