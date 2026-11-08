'use client';

import PaymentReviewShell from '../medical-payments/PaymentReviewShell';
import TakamolPaymentReview from './TakamolPaymentReview';

export default function TakamolPaymentsDashboard({transport}:{transport?:typeof fetch}){
 return <PaymentReviewShell service="takamol"><TakamolPaymentReview transport={transport}/></PaymentReviewShell>;
}
