import { bangladeshDistrictsByDivision } from '../bangladesh-districts';

const labels = {
  Dhaka: [
    'ঢাকা',
    'ঢাকা',
    'ফরিদপুর',
    'গাজীপুর',
    'গোপালগঞ্জ',
    'কিশোরগঞ্জ',
    'মাদারীপুর',
    'মানিকগঞ্জ',
    'মুন্সীগঞ্জ',
    'নারায়ণগঞ্জ',
    'নরসিংদী',
    'রাজবাড়ী',
    'শরীয়তপুর',
    'টাঙ্গাইল',
  ],
  Chattogram: [
    'চট্টগ্রাম',
    'বান্দরবান',
    'ব্রাহ্মণবাড়িয়া',
    'চাঁদপুর',
    'চট্টগ্রাম',
    'কুমিল্লা',
    'কক্সবাজার',
    'ফেনী',
    'খাগড়াছড়ি',
    'লক্ষ্মীপুর',
    'নোয়াখালী',
    'রাঙ্গামাটি',
  ],
  Rajshahi: [
    'রাজশাহী',
    'বগুড়া',
    'জয়পুরহাট',
    'নওগাঁ',
    'নাটোর',
    'চাঁপাইনবাবগঞ্জ',
    'পাবনা',
    'রাজশাহী',
    'সিরাজগঞ্জ',
  ],
  Khulna: [
    'খুলনা',
    'বাগেরহাট',
    'চুয়াডাঙ্গা',
    'যশোর',
    'ঝিনাইদহ',
    'খুলনা',
    'কুষ্টিয়া',
    'মাগুরা',
    'মেহেরপুর',
    'নড়াইল',
    'সাতক্ষীরা',
  ],
  Barishal: ['বরিশাল', 'বরগুনা', 'বরিশাল', 'ভোলা', 'ঝালকাঠি', 'পটুয়াখালী', 'পিরোজপুর'],
  Sylhet: ['সিলেট', 'হবিগঞ্জ', 'মৌলভীবাজার', 'সুনামগঞ্জ', 'সিলেট'],
  Rangpur: [
    'রংপুর',
    'দিনাজপুর',
    'গাইবান্ধা',
    'কুড়িগ্রাম',
    'লালমনিরহাট',
    'নীলফামারী',
    'পঞ্চগড়',
    'রংপুর',
    'ঠাকুরগাঁও',
  ],
  Mymensingh: ['ময়মনসিংহ', 'জামালপুর', 'ময়মনসিংহ', 'নেত্রকোণা', 'শেরপুর'],
};

export const partnerDistricts = Object.entries(bangladeshDistrictsByDivision).flatMap(
  ([division, districts]) => {
    const [divisionBn, ...districtLabels] = labels[division as keyof typeof labels];
    return districts.map((district, index) => ({
      division,
      district,
      divisionBn,
      districtBn: districtLabels[index],
    }));
  },
);

export { partnerUpazilas } from './partner-upazilas';
