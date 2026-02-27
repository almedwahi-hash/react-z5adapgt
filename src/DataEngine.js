export const processRelationalData = (workbook, XLSX) => {
  const sheetNames = workbook.SheetNames;
  const getSheetData = (keyword) => {
    const name = sheetNames.find((n) =>
      n.toLowerCase().includes(keyword.toLowerCase())
    );
    return name
      ? XLSX.utils.sheet_to_json(workbook.Sheets[name], { raw: true })
      : [];
  };

  const formatDateStr = (val) => {
    if (!val) return null;
    if (typeof val === 'number') {
      const d = XLSX.SSF.parse_date_code(val);
      return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(
        2,
        '0'
      )}`;
    }
    if (typeof val === 'string') {
      let clean = val.split(' ')[0];
      const d = new Date(clean);
      if (!isNaN(d))
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
          2,
          '0'
        )}-${String(d.getDate()).padStart(2, '0')}`;
      return clean;
    }
    return null;
  };

  const hotels = getSheetData('hotel')
    .map((h) => ({
      id: h['Hotel_ID'],
      name: h['Hotel_Name'] || h['Hotel_Name_AR'],
      city: h['City'],
      country: h['Country'],
      currency: h['Currency'] || 'RUB',
    }))
    .filter((h) => h.id);

  const rooms = getSheetData('room')
    .map((r) => ({
      id: r['Room_ID'],
      hotelId: r['Hotel_ID'],
      name: r['Room_Type_Name'] || r['Room_Type_Name_AR'],
    }))
    .filter((r) => r.id);

  // 💡 التحديث هنا: جلب حقل Season_Type من الإكسل
  const seasons = getSheetData('season')
    .map((s) => ({
      id: s['Season_ID'],
      hotelId: s['Hotel_ID'],
      startDate: formatDateStr(s['Start_Date']),
      endDate: formatDateStr(s['End_Date']),
      type: s['Season_Type'], // لجلب Weekday أو Weekend أو Standard
    }))
    .filter((s) => s.id && s.startDate);

  const rates = getSheetData('rate')
    .map((r) => ({
      rateId: r['Rate_ID'],
      hotelId: r['Hotel_ID'],
      roomId: r['Room_ID'],
      seasonId: r['Season_ID'],
      sgl: parseFloat(r['SGL_Rate']) || 0,
      dbl: parseFloat(r['DBL_Rate']) || 0,
      trp: parseFloat(r['TRP_Rate']) || 0,
      extraChild_0_5: parseFloat(r['Extra_Child_0_5']) || 0,
      extraChild_6_11: parseFloat(r['Extra_Child_6_11']) || 0,
      extraAdult: parseFloat(r['Extra_Adult']) || 0,
    }))
    .filter((r) => r.rateId);

  const services = getSheetData('service')
    .map((s) => ({
      id: s['Service_ID'],
      country: s['Country'],
      city: s['City'],
      category: s['Category'],
      name: s['Service_Name'],
      maxPersons: parseInt(s['Max_Persons']) || 99,
      price: parseFloat(s['Price']) || 0,
      pricingType: s['Pricing_Type'] || 'Fixed_Trip',
    }))
    .filter((s) => s.id);

  return { hotels, rooms, seasons, rates, services };
};

export const calculateTripCost = (
  db,
  hotelId,
  roomId,
  startDateStr,
  endDateStr,
  occupancyType,
  childrenAges = []
) => {
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  let totalCost = 0;

  for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear(),
      m = String(d.getMonth() + 1).padStart(2, '0'),
      day = String(d.getDate()).padStart(2, '0');
    const currentDateStr = `${y}-${m}-${day}`;

    // 💡 الذكاء هنا: تحديد يوم الأسبوع
    // 0: الأحد, 1: الاثنين, 2: الثلاثاء, 3: الأربعاء, 4: الخميس, 5: الجمعة, 6: السبت
    const dayOfWeek = d.getDay();
    let expectedType = '';

    if ([0, 1, 5, 6].includes(dayOfWeek)) {
      // الجمعة، السبت، الأحد، والاثنين -> Weekend
      expectedType = 'Weekend';
    } else {
      // الثلاثاء، الأربعاء، والخميس -> Weekday
      expectedType = 'Weekday';
    }

    // جلب كل المواسم المتاحة لهذا التاريخ وهذا الفندق
    const validSeasons = db.seasons.filter(
      (s) =>
        s.hotelId === hotelId &&
        currentDateStr >= s.startDate &&
        currentDateStr <= s.endDate
    );
    if (validSeasons.length === 0) continue;

    // 1. البحث عن الموسم المطابق لليوم (Weekday أو Weekend)
    let activeSeason = validSeasons.find((s) => s.type === expectedType);

    // 2. إذا لم يجد (مثل الفنادق العادية)، يبحث عن موسم ليس Weekday وليس Weekend
    if (!activeSeason) {
      activeSeason = validSeasons.find(
        (s) => s.type !== 'Weekday' && s.type !== 'Weekend'
      );
    }

    // 3. كحل أخير لتجنب الأخطاء، يأخذ أول موسم متاح
    if (!activeSeason) {
      activeSeason = validSeasons[0];
    }

    const activeRate = db.rates.find(
      (r) =>
        r.hotelId === hotelId &&
        r.roomId === roomId &&
        r.seasonId === activeSeason.id
    );
    if (!activeRate) continue;

    // إضافة سعر الغرفة
    if (occupancyType === 'SGL') totalCost += activeRate.sgl;
    else if (occupancyType === 'DBL') totalCost += activeRate.dbl;
    else if (occupancyType === 'TRP') totalCost += activeRate.trp;

    // إضافة أسعار الأطفال والبالغين الإضافيين
    childrenAges.forEach((age) => {
      if (age <= 5) totalCost += activeRate.extraChild_0_5;
      else if (age >= 6 && age <= 11) totalCost += activeRate.extraChild_6_11;
      else if (age >= 12) totalCost += activeRate.extraAdult;
    });
  }
  return { totalCost };
};
