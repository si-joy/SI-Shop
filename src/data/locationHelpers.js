import locationData from "./bangladesh-locations.json";

// City thanas and popular areas missing from the main data file.
// `areas` are well-known neighbourhood names customers type while searching.
const EXTRA_THANAS = {
  Dhaka: [
    { name: "Banani", bnName: "বনানী", areas: ["Mohakhali", "মহাখালী", "Banani DOHS"] },
    { name: "Vatara", bnName: "ভাটারা", areas: ["Bashundhara", "বসুন্ধরা", "Nadda", "Kuril"] },
    { name: "Wari", bnName: "ওয়ারী", areas: ["Tikatuli", "Narinda"] },
    { name: "Mugda", bnName: "মুগদা", areas: ["Manda", "Basabo"] },
    { name: "Hatirjheel", bnName: "হাতিরঝিল", areas: ["Moghbazar", "মগবাজার", "Eskaton"] },
    { name: "Rupnagar", bnName: "রূপনগর", areas: ["Mirpur 7"] },
    { name: "Bhashantek", bnName: "ভাষানটেক", areas: ["Mirpur 14"] },
    { name: "Uttara East", bnName: "উত্তরা পূর্ব", areas: ["Uttara Sector 1-9"] },
    { name: "Uttara West", bnName: "উত্তরা পশ্চিম", areas: ["Uttara Sector 10-14"] },
  ],
  Chattogram: [
    { name: "Sadarghat", bnName: "সদরঘাট", areas: [] },
    { name: "Chawkbazar", bnName: "চকবাজার", areas: ["GEC", "Agrabad"] },
  ],
  Gazipur: [
    { name: "Joydebpur", bnName: "জয়দেবপুর", areas: [] },
    { name: "Basan", bnName: "বাসন", areas: ["Chowrasta", "চৌরাস্তা"] },
    { name: "Gacha", bnName: "গাছা", areas: [] },
    { name: "Konabari", bnName: "কোনাবাড়ী", areas: [] },
    { name: "Kashimpur", bnName: "কাশিমপুর", areas: [] },
    { name: "Pubail", bnName: "পূবাইল", areas: [] },
    { name: "Tongi East", bnName: "টঙ্গী পূর্ব", areas: [] },
    { name: "Tongi West", bnName: "টঙ্গী পশ্চিম", areas: [] },
  ],
  Khulna: [
    { name: "Labanchora", bnName: "লবণচরা", areas: [] },
    { name: "Harintana", bnName: "হরিণটানা", areas: [] },
    { name: "Aranghata", bnName: "আড়ংঘাটা", areas: [] },
  ],
  Rajshahi: [
    { name: "Chandrima", bnName: "চন্দ্রিমা", areas: [] },
    { name: "Kashiadanga", bnName: "কাশিয়াডাঙ্গা", areas: [] },
    { name: "Katakhali", bnName: "কাটাখালী", areas: [] },
    { name: "Karnahar", bnName: "কর্ণহার", areas: [] },
    { name: "Damkura", bnName: "দামকুড়া", areas: [] },
    { name: "Belpukur", bnName: "বেলপুকুর", areas: [] },
    { name: "Airport (Rajshahi)", bnName: "এয়ারপোর্ট", areas: [] },
  ],
  Sylhet: [
    { name: "Kotwali", bnName: "কোতোয়ালী", areas: ["Amberkhana", "Bondor Bazar"] },
    { name: "Shah Paran", bnName: "শাহপরাণ", areas: [] },
    { name: "Moglabazar", bnName: "মোগলাবাজার", areas: [] },
    { name: "Airport (Sylhet)", bnName: "এয়ারপোর্ট", areas: [] },
  ],
  Barisal: [
    { name: "Kawnia", bnName: "কাউনিয়া", areas: [] },
    { name: "Bandar", bnName: "বন্দর", areas: [] },
    { name: "Airport (Barisal)", bnName: "এয়ারপোর্ট", areas: [] },
  ],
};

const text = (value) => String(value ?? "").trim();

function keywordsOf(item) {
  return [
    item.bnName,
    ...(item.aliases || []),
    ...(item.areas || []).flatMap((area) =>
      typeof area === "string" ? [area] : [area.name, area.bnName, ...(area.aliases || [])]
    ),
  ]
    .map(text)
    .filter(Boolean);
}

// সব Division থেকে District বের করা
export const districts = locationData.divisions
  .flatMap((division) => division.districts)
  .map((district) => ({
    ...district,
    upazilas: [...(district.upazilas || []), ...(EXTRA_THANAS[district.name] || [])],
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

// Searchable Dropdown-এর জন্য District Options
export const districtOptions = districts.map((district) => ({
  value: district.name,
  label: `${district.bnName} (${district.name})`,
  keywords: keywordsOf(district),
}));

// নির্বাচিত জেলার Upazila / Thana Options (বর্ণানুক্রমে)
export function getUpazilaOptions(districtName) {
  const district = districts.find((item) => item.name === districtName);

  if (!district) return [];

  const seen = new Set();

  return district.upazilas
    .filter((upazila) => {
      const key = text(upazila.name).toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((upazila) => ({
      value: upazila.name,
      label: `${upazila.bnName || upazila.name} (${upazila.name})`,
      keywords: keywordsOf(upazila),
    }))
    .sort((a, b) => a.value.localeCompare(b.value));
}
