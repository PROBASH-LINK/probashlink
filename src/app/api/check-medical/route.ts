import { NextResponse } from 'next/server';
import puppeteer from 'puppeteer';

export async function POST(req: Request) {
    let browser;
    try {
        const { passportNo } = await req.json();
        
        if (!passportNo) {
            return NextResponse.json({ error: 'Passport Number is required' }, { status: 400 });
        }

        // ১. ব্রাউজার লঞ্চ
        browser = await puppeteer.launch({ 
            headless: false,
            defaultViewport: null,
            args: ['--start-maximized', '--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled'] 
        });
        
        const page = await browser.newPage();
        
        // WebDriver Hide
        await page.evaluateOnNewDocument(() => {
            Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        });

        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36');

        console.log('[AI BOT] Navigating...');
        await page.goto('https://wafid.com/en/medical-status-search/', { waitUntil: 'networkidle2', timeout: 60000 });

        await new Promise(r => setTimeout(r, 3000));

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
            await new Promise(r => setTimeout(r, 500));
            await inputs[0].type(passportNo, { delay: 100 });
        }

        // ৪. ন্যাশনালিটি সিলেক্ট
        console.log('[AI BOT] Selecting Nationality...');
        await page.keyboard.press('Tab');
        await new Promise(r => setTimeout(r, 500));
        await page.keyboard.press('Space');
        await new Promise(r => setTimeout(r, 500));
        await page.keyboard.type('Bangladeshi', { delay: 100 });
        await new Promise(r => setTimeout(r, 1000));
        await page.keyboard.press('Enter');

        // ৫. হিউম্যান ক্লিক (চেক বাটন)
        console.log('[AI BOT] Clicking Check...');
        await new Promise(r => setTimeout(r, 1000));
        
        const checkBtn = await page.$('button[type="submit"]');
        if (checkBtn) {
            const box = await checkBtn.boundingBox();
            if (box) {
                await page.mouse.move(box.x + 10, box.y + 10, { steps: 20 });
                await new Promise(r => setTimeout(r, 300));
                await page.mouse.down();
                await new Promise(r => setTimeout(r, 100));
                await page.mouse.up();
            }
        } else {
            await page.keyboard.press('Enter');
        }

        // ============================================================
        // ৬. রেজাল্ট রিড করা (Deep Scan Logic)
        // ============================================================
        console.log('[AI BOT] ⏳ Waiting for result page to render...');
        
        // পেজ লোড হওয়ার জন্য নেটওয়ার্ক শান্ত হওয়া পর্যন্ত অপেক্ষা
        try {
            await page.waitForNetworkIdle({ idleTime: 1000, timeout: 15000 });
        } catch(e) {
            console.log('Network idle timeout, continuing anyway...');
        }

        // রেজাল্ট আসা পর্যন্ত অপেক্ষা (সর্বোচ্চ ২ মিনিট)
        // আমরা এমন কিছু খুঁজছি যা রেজাল্ট পেজেই থাকে (যেমন: "GCC Slip No", "Candidate information" ইত্যাদি)
        try {
            await page.waitForFunction(() => {
                const body = document.body.innerText.toUpperCase();
                return body.includes('FIT') || 
                       body.includes('UNFIT') || 
                       body.includes('IN-PROGRESS') || 
                       body.includes('IN PROGRESS') ||
                       body.includes('CANDIDATE INFORMATION') || // রেজাল্ট পেজের কমন টেক্সট
                       body.includes('NO RECORD FOUND');
            }, { timeout: 120000 });
        } catch (e) {
            console.log('Wait timeout, trying to read whatever is on screen...');
        }

        console.log('[AI BOT] 🔍 Scanning text...');

        // টেক্সট এক্সট্রাকশন (আরো শক্তিশালী লজিক)
        const statusText = await page.evaluate(() => {
            const bodyText = document.body.innerText.toUpperCase();
            
            // ১. সরাসরি স্ট্যাটাস চেক
            if (bodyText.includes('UNFIT')) return 'UNFIT'; // UNFIT আগে চেক করতে হবে কারণ FIT শব্দটি UNFIT এর মধ্যেও থাকে
            
            // ২. FIT চেক করার সময় সাবধানতা (যাতে UNFIT বা BENEFITS এর সাথে না মিলে যায়)
            // আমরা রেগুলার এক্সপ্রেশন বা স্পেস সহ চেক করব
            if (bodyText.match(/\bFIT\b/) || (bodyText.includes('FIT') && !bodyText.includes('BENEFIT'))) return 'FIT';

            if (bodyText.includes('IN-PROGRESS') || bodyText.includes('IN PROGRESS')) return 'IN-PROGRESS';
            if (bodyText.includes('UNDER-REVIEW') || bodyText.includes('UNDER REVIEW')) return 'UNDER REVIEW';
            
            // ৩. যদি কোনো স্ট্যাটাস না পায়, কিন্তু "Candidate information" লেখা থাকে, তার মানে রেজাল্ট এসেছে কিন্তু আমরা বুঝিনি
            if (bodyText.includes('CANDIDATE INFORMATION')) {
                return 'MANUAL CHECK NEEDED'; // অন্তত বোঝা যাবে যে পেজ লোড হয়েছে
            }

            return 'NOT FOUND';
        });

        console.log(`[AI BOT] 🎉 FINAL STATUS: ${statusText}`);
        
        await new Promise(r => setTimeout(r, 2000));
        await browser.close();
        
        return NextResponse.json({ passportNo, status: statusText });

    } catch (error: any) {
        console.error('[AI BOT] ❌ ERROR:', error.message);
        if (browser) {
            // await browser.close(); 
        }
        return NextResponse.json({ error: 'Process Failed', details: error.message }, { status: 500 });
    }
}