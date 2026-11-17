'use client';
export default function ErrorPage({reset}:{reset:()=>void}){
 return <main style={{maxWidth:560,margin:'15vh auto',padding:32}}><h1>Could not open Master Dashboard</h1><p>Please check your connection and try again.</p><button onClick={reset}>Try again</button> <a href="/login">Sign in</a></main>;
}
