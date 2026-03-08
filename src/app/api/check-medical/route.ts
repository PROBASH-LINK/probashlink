import { NextResponse } from 'next/server';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

// Vercel-এ API যেন তাড়াতাড়ি টাইমআউট না হয় তার জন্য (Hobby Plan-এ সর্বোচ্চ 60s)
export const maxDuration = 60; 
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
    let browser;
    try {
        const body = await req.json().catch(() => ({}));
        const passportNo = body.passportNo;
        
        if (!passportNo) {
            return NextResponse.json({ error: 'Passport Number is required' }, { status: 400 });
        }

        console.log(`[AI BOT] Processing Passport: ${passportNo}`);

        // ==========================================
        // Vercel-Specific Browser Launch Logic
        // ==========================================
        browser = await puppeteer.launch({
            args:[...chromium.args, '--disable-blink-features=AutomationControlled'],
            defaultViewport: chromium.defaultViewport,
            executablePath: await chromium.executablePath(),
            headless: chromium.headless,
            ignoreHTTPSErrors: true,
        });
        
        const page = await browser.newPage();
        
        // WebDriver Hide (বট ডিটেকশন বাইপাস)
        await page.evaluateOnNewDocument(() => {
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        });

        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36');

        console.log('[AI BOT] Navigating to Wafid...');
        await page.goto('https://wafid.com/en/medical-status-search/', { waitUntil: 'domcontentloaded', timeout: 50000 });

        await new Promise(r => setTimeout(r, 1500));

        // ২. "By Passport Number" চেক
        try {
            const labels = await page.$$('label');
            for (const label of labels) {
                const text = await page.evaluate(el => el.textContent, label);
                if (text && text.includes('Passport Number')) {
                    await label.click();
                    break;
                }
            }
        } catch (e) {}

        // ৩. পাসপোর্ট নাম্বার টাইপ
        console.log('[AI BOT] Typing Passport...');
        const inputs = await page.$$('input[type="text"]');
        if (inputs.length > 0) {
            await inputs[0].click({ clickCount: 3 });
            await inputs[0].press('Backspace');
            await new Promise(r => setTimeout(r, 200));
            await inputs[0].type(passportNo, { delay: 50 });
        }

        // ۴. ন্যাশনালিটি সিলেক্ট
        console.log('[AI BOT] Selecting Nationality...');
        await page.keyboard.press('Tab');
        await new Promise(r => setTimeout(r, 300));
        await page.keyboard.press('Space');
        await new Promise(r => setTimeout(r, 300));
        await page.keyboard.type('Bangladeshi', { delay: 50 });
        await new Promise(r => setTimeout(r, 500));
        await page.keyboard.press('Enter');

        // ৫. চেক বাটন ক্লিক
        console.log('[AI BOT] Clicking Check...');
        await new Promise(r => setTimeout(r, 500));
        
        const checkBtn = await page.$('button[type="submit"]');
        if (checkBtn) {
            await checkBtn.click();
        } else {
            await page.keyboard.press('Enter');
        }

        // ৬. রেজাল্ট রিড করা (Smart Retry Loop)
        console.log('[AI BOT] ⏳ Waiting for result page to render...');
        await new Promise(r => setTimeout(r, 1500));

        let statusText = 'NOT FOUND';
        let attempts = 0;

        while (attempts < 3) {
            try {
                attempts++;
                console.log(`[AI BOT] Scan attempt ${attempts}...`);
                
                const resultHandle = await page.waitForFunction(() => {
                    if (!document.body) return false;
                    const body = document.body.innerText.toUpperCase();
                    
                    if (body.includes('UNFIT')) return 'UNFIT';
                    if (body.match(/\bFIT\b/) || (body.includes('FIT') && !body.includes('BENEFIT'))) return 'FIT';
                    if (body.includes('IN-PROGRESS') || body.includes('IN PROGRESS')) return 'IN-PROGRESS';
                    if (body.includes('UNDER-REVIEW') || body.includes('UNDER REVIEW')) return 'UNDER REVIEW';
                    if (body.includes('CANDIDATE INFORMATION')) return 'MANUAL CHECK NEEDED';
                    if (body.includes('NO RECORD FOUND')) return 'NO RECORD FOUND';
                    if (body.includes('PLEASE ENTER VALID')) return 'INVALID INPUT';
                    
                    return false; 
                }, { timeout: 15000 }); 
                
                statusText = await resultHandle.jsonValue();
                break; 
                
            } catch (e: any) {
                if (e.message && (e.message.includes('Execution context was destroyed') || e.message.includes('detached frame') || e.message.includes('Target closed'))) {
                    console.log('[AI BOT] 🔄 Navigation detected. Waiting for new page...');
                    await new Promise(r => setTimeout(r, 2000)); 
                } else {
                    console.log('[AI BOT] ⚠️ Wait timeout. Target not found yet.');
                    break;
                }
            }
        }

        console.log(`[AI BOT] 🎉 FINAL STATUS: ${statusText}`);
        
        await browser.close();
        return NextResponse.json({ passportNo, status: statusText });

    } catch (error: any) {
        console.error('[AI BOT] ❌ ERROR:', error.message);
        if (browser) {
            await browser.close().catch(() => {});
        }
        return NextResponse.json({ error: 'Process Failed', details: error.message }, { status: 500 });
    }
}