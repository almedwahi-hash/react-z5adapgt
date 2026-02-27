import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { processRelationalData, calculateTripCost } from './DataEngine';

export default function App() {
  const [db, setDb] = useState(null);
  const [exchangeRates, setExchangeRates] = useState({});
  const [markupRate, setMarkupRate] = useState(15);
  const [baseCurrency, setBaseCurrency] = useState('USD');
  const [isFetchingRates, setIsFetchingRates] = useState(false);
  const [clientName, setClientName] = useState('');
  const [logo, setLogo] = useState(null);

  // 💡 تم تحديث الحالة لتشمل عدد الأطفال (childrenCount) ومصفوفة أعمارهم (childrenAges)
  const [destinations, setDestinations] = useState([
    {
      id: Date.now(),
      country: '',
      city: '',
      hotelId: '',
      roomId: '',
      occupancy: 'DBL',
      roomsCount: 1,
      adults: 2,
      childrenCount: 0,
      childrenAges: [],
      checkIn: '',
      checkOut: '',
      services: [],
      result: null,
    },
  ]);
  const [overallNetUSD, setOverallNetUSD] = useState(0);
  const [isCalculated, setIsCalculated] = useState(false);

  useEffect(() => {
    const savedDb = localStorage.getItem('arcadia_db');
    if (savedDb) setDb(JSON.parse(savedDb));
    const savedLogo = localStorage.getItem('arcadia_logo');
    if (savedLogo) setLogo(savedLogo);
  }, []);

  const fetchLiveExchangeRates = async (currencyBase, currenciesToFetch) => {
    setIsFetchingRates(true);
    try {
      const res = await fetch(
        `https://api.exchangerate-api.com/v4/latest/${currencyBase}`
      );
      const data = await res.json();
      const newRates = {};
      currenciesToFetch.forEach((c) => {
        newRates[c] = data.rates[c] || 1;
      });
      setExchangeRates(newRates);
      setIsCalculated(false);
    } catch (error) {
      console.error('فشل جلب أسعار الصرف', error);
    }
    setIsFetchingRates(false);
  };

  useEffect(() => {
    if (db) {
      const currencies = [...new Set(db.hotels.map((h) => h.currency))];
      fetchLiveExchangeRates(baseCurrency, currencies);
    }
  }, [baseCurrency, db]);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onload = (evt) => {
      const parsedDb = processRelationalData(
        XLSX.read(evt.target.result, { type: 'binary' }),
        XLSX
      );
      setDb(parsedDb);
      try {
        localStorage.setItem('arcadia_db', JSON.stringify(parsedDb));
      } catch (err) {}
    };
    reader.readAsBinaryString(file);
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const base64Logo = evt.target.result;
        setLogo(base64Logo);
        try {
          localStorage.setItem('arcadia_logo', base64Logo);
        } catch (err) {}
      };
      reader.readAsDataURL(file);
    }
  };

  const handleClearDatabase = () => {
    if (
      window.confirm(
        'هل أنت متأكد أنك تريد مسح قاعدة البيانات الحالية لرفع ملف جديد؟'
      )
    ) {
      localStorage.removeItem('arcadia_db');
      setDb(null);
      setDestinations([
        {
          id: Date.now(),
          country: '',
          city: '',
          hotelId: '',
          roomId: '',
          occupancy: 'DBL',
          roomsCount: 1,
          adults: 2,
          childrenCount: 0,
          childrenAges: [],
          checkIn: '',
          checkOut: '',
          services: [],
          result: null,
        },
      ]);
      setIsCalculated(false);
    }
  };

  const handleExchangeRateChange = (currency, value) => {
    setExchangeRates({ ...exchangeRates, [currency]: parseFloat(value) || 1 });
    setIsCalculated(false);
  };

  const updateDest = (id, field, value) => {
    setDestinations(
      destinations.map((d) => {
        if (d.id === id) {
          let updated = { ...d, [field]: value };
          if (field === 'country') {
            updated.city = '';
            updated.hotelId = '';
            updated.roomId = '';
            updated.services = [];
          }
          if (field === 'city') {
            updated.hotelId = '';
            updated.roomId = '';
            updated.services = [];
          }
          return updated;
        }
        return d;
      })
    );
    setIsCalculated(false);
  };

  // 💡 دالة معالجة إضافة الأطفال وفتح خانات الأعمار
  const handleChildrenCountChange = (destId, countStr) => {
    const count = parseInt(countStr) || 0;
    setDestinations(
      destinations.map((d) => {
        if (d.id === destId) {
          let newAges = [...d.childrenAges];
          if (count > newAges.length) {
            while (newAges.length < count) newAges.push(5); // العمر الافتراضي 5 سنوات
          } else if (count < newAges.length) {
            newAges = newAges.slice(0, count);
          }
          return { ...d, childrenCount: count, childrenAges: newAges };
        }
        return d;
      })
    );
    setIsCalculated(false);
  };

  const handleChildAgeChange = (destId, index, ageStr) => {
    const age = parseInt(ageStr) || 0;
    setDestinations(
      destinations.map((d) => {
        if (d.id === destId) {
          const newAges = [...d.childrenAges];
          newAges[index] = age;
          return { ...d, childrenAges: newAges };
        }
        return d;
      })
    );
    setIsCalculated(false);
  };

  const addService = (destId) => {
    setDestinations(
      destinations.map((d) =>
        d.id === destId
          ? {
              ...d,
              services: [
                ...d.services,
                {
                  id: Date.now(),
                  category: '',
                  dbId: '',
                  name: '',
                  price: 0,
                  pricingType: '',
                  quantity: 1,
                },
              ],
            }
          : d
      )
    );
    setIsCalculated(false);
  };

  const updateServiceCategory = (destId, serviceId, category) => {
    setDestinations(
      destinations.map((d) =>
        d.id === destId
          ? {
              ...d,
              services: d.services.map((s) =>
                s.id === serviceId
                  ? { ...s, category: category, dbId: '', name: '', price: 0 }
                  : s
              ),
            }
          : d
      )
    );
    setIsCalculated(false);
  };

  const handleServiceSelect = (destId, serviceId, selectedDbSrvId) => {
    const srvObj = db.services.find((s) => s.id === selectedDbSrvId);
    if (!srvObj) return;
    setDestinations(
      destinations.map((d) =>
        d.id === destId
          ? {
              ...d,
              services: d.services.map((s) =>
                s.id === serviceId
                  ? {
                      ...s,
                      dbId: srvObj.id,
                      name: srvObj.name,
                      price: srvObj.price,
                      pricingType: srvObj.pricingType,
                      quantity: 1,
                    }
                  : s
              ),
            }
          : d
      )
    );
    setIsCalculated(false);
  };

  const removeService = (destId, serviceId) => {
    setDestinations(
      destinations.map((d) =>
        d.id === destId
          ? { ...d, services: d.services.filter((s) => s.id !== serviceId) }
          : d
      )
    );
    setIsCalculated(false);
  };

  const addDestination = () => {
    const lastDest = destinations[destinations.length - 1];
    setDestinations([
      ...destinations,
      {
        id: Date.now(),
        country: '',
        city: '',
        hotelId: '',
        roomId: '',
        occupancy: 'DBL',
        roomsCount: 1,
        adults: 2,
        childrenCount: 0,
        childrenAges: [],
        checkIn: lastDest.checkOut || '',
        checkOut: '',
        services: [],
        result: null,
      },
    ]);
    setIsCalculated(false);
  };

  const calculateNights = (inDate, outDate) => {
    if (!inDate || !outDate) return 0;
    const diff = new Date(outDate) - new Date(inDate);
    return diff > 0 ? diff / (1000 * 60 * 60 * 24) : 0;
  };

  const handleCalculateAll = () => {
    let totalNetBaseCurrency = 0;
    const updatedDests = destinations.map((dest) => {
      if (!dest.hotelId || !dest.checkIn || !dest.checkOut)
        return {
          ...dest,
          result: { error: '⚠️ الرجاء إكمال بيانات الفندق والتواريخ' },
        };
      const nights = calculateNights(dest.checkIn, dest.checkOut);
      if (nights <= 0)
        return {
          ...dest,
          result: { error: '⚠️ تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول' },
        };

      const hotel = db.hotels.find((h) => h.id === dest.hotelId);
      const currency = hotel ? hotel.currency : 'RUB';
      const exRate = exchangeRates[currency] || 1;

      // 💡 تمرير أعمار الأطفال لدالة الحساب
      let hotelNetLocal =
        calculateTripCost(
          db,
          dest.hotelId,
          dest.roomId,
          dest.checkIn,
          dest.checkOut,
          dest.occupancy,
          dest.childrenAges
        ).totalCost * dest.roomsCount;
      let servicesNetLocal = dest.services.reduce(
        (sum, s) => sum + s.price * s.quantity,
        0
      );

      let destNetLocal = hotelNetLocal + servicesNetLocal;
      let destNetBase = destNetLocal / exRate;

      totalNetBaseCurrency += destNetBase;
      return {
        ...dest,
        result: {
          nights,
          hotelNetLocal,
          servicesNetLocal,
          destNetLocal,
          currency,
          destNetBase,
        },
      };
    });

    setDestinations(updatedDests);
    setOverallNetUSD(totalNetBaseCurrency);
    setIsCalculated(true);
  };

  const getUniqueCountries = () =>
    db ? [...new Set(db.hotels.map((h) => h.country))] : [];
  const getUniqueCities = (country) =>
    db
      ? [
          ...new Set(
            db.hotels.filter((h) => h.country === country).map((h) => h.city)
          ),
        ]
      : [];
  const getServiceCategories = (city) =>
    db
      ? [
          ...new Set(
            db.services.filter((s) => s.city === city).map((s) => s.category)
          ),
        ]
      : [];

  const inputStyle = {
    padding: '8px',
    borderRadius: '5px',
    border: '1px solid #bdc3c7',
    color: '#000',
    backgroundColor: '#fff',
  };

  return (
    <div
      style={{
        padding: '20px',
        fontFamily: 'Arial',
        direction: 'rtl',
        maxWidth: '900px',
        margin: 'auto',
        background: '#f4f7f6',
        minHeight: '100vh',
      }}
    >
      <style>
        {`
                    @media print {
                        body { background: #fff; -webkit-print-color-adjust: exact; }
                        .no-print { display: none !important; }
                        .print-only { display: block !important; }
                        .invoice-box { box-shadow: none !important; border: none !important; border-bottom: 2px dashed #ddd !important; padding-bottom: 20px !important; }
                        .page-break { page-break-inside: avoid; }
                        .footer { position: fixed; bottom: 0; left: 0; width: 100%; text-align: center; font-size: 13px; color: #7f8c8d; padding: 10px 0; border-top: 1px solid #eee; background: #fff; }
                    }
                    .print-only { display: none; }
                `}
      </style>

      <div
        className="print-only"
        style={{
          marginBottom: '30px',
          borderBottom: '3px solid #2c3e50',
          paddingBottom: '20px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h1
              style={{
                color: '#2c3e50',
                margin: '0',
                fontSize: '30px',
                fontWeight: '900',
                letterSpacing: '1px',
              }}
            >
              ARCADIA TOURISM COMPANY
            </h1>
            <p
              style={{ margin: '5px 0', color: '#e74c3c', fontWeight: 'bold' }}
            >
              Your Gateway to the World
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {logo ? (
              <img
                src={logo}
                alt="Arcadia Logo"
                style={{
                  maxHeight: '90px',
                  maxWidth: '180px',
                  objectFit: 'contain',
                }}
              />
            ) : (
              <div
                style={{
                  width: '90px',
                  height: '90px',
                  background: '#ecf0f1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid #bdc3c7',
                }}
              >
                <span style={{ color: '#7f8c8d', fontSize: '11px' }}>
                  بدون شعار
                </span>
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '30px',
            background: '#f8f9fa',
            padding: '15px',
            borderRadius: '8px',
          }}
        >
          <div style={{ fontSize: '16px' }}>
            <p style={{ margin: '0 0 5px 0' }}>
              <strong>عرض سعر مقدم إلى:</strong>
            </p>
            <h3 style={{ margin: '0', color: '#2980b9' }}>
              {clientName || 'عميل كبار الشخصيات (VIP)'}
            </h3>
          </div>
          <div
            style={{ textAlign: 'left', fontSize: '14px', color: '#34495e' }}
          >
            <p style={{ margin: '2px 0' }}>
              <strong>التاريخ:</strong> {new Date().toLocaleDateString('en-GB')}
            </p>
            <p style={{ margin: '2px 0' }}>
              <strong>الرقم المرجعي:</strong> ARC-
              {Date.now().toString().slice(-6)}
            </p>
          </div>
        </div>
      </div>

      <div
        className="no-print"
        style={{
          background: '#2c3e50',
          padding: '15px',
          borderRadius: '8px',
          color: '#fff',
          marginBottom: '20px',
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '15px',
          }}
        >
          <h3 style={{ margin: 0, color: '#f1c40f' }}>
            ⚙️ إعدادات التسعير والعميل:
          </h3>
          <div style={{ display: 'flex', gap: '10px' }}>
            {db && (
              <button
                onClick={handleClearDatabase}
                style={{
                  padding: '5px 10px',
                  background: '#e74c3c',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '5px',
                  cursor: 'pointer',
                }}
              >
                🔄 تحديث الداتا
              </button>
            )}
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
              style={{
                padding: '5px 10px',
                borderRadius: '5px',
                background: '#ecf0f1',
                fontWeight: 'bold',
              }}
            >
              <option value="USD">دولار أمريكي (USD)</option>
              <option value="EUR">يورو (EUR)</option>
            </select>
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '20px',
            marginBottom: '15px',
          }}
        >
          <div>
            <label style={{ display: 'block', marginBottom: '5px' }}>
              اسم العميل للفاتورة:{' '}
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="اكتب اسم العميل..."
              style={{ width: '100%', ...inputStyle }}
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '5px' }}>
              رفع شعار الشركة (يُحفظ تلقائياً):{' '}
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              style={{ width: '100%', ...inputStyle, background: '#ecf0f1' }}
            />
          </div>
        </div>
        {db && (
          <div
            style={{
              display: 'flex',
              gap: '20px',
              flexWrap: 'wrap',
              alignItems: 'center',
              background: '#34495e',
              padding: '10px',
              borderRadius: '5px',
            }}
          >
            <strong style={{ color: '#ecf0f1' }}>💱 أسعار الصرف:</strong>
            {Object.keys(exchangeRates).map((currency) => (
              <div
                key={currency}
                style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
              >
                <label style={{ fontSize: '14px' }}>1 {baseCurrency} = </label>
                <input
                  type="number"
                  step="0.01"
                  value={exchangeRates[currency]}
                  onChange={(e) =>
                    handleExchangeRateChange(currency, e.target.value)
                  }
                  style={{ width: '80px', ...inputStyle }}
                />
                <span style={{ fontSize: '14px', fontWeight: 'bold' }}>
                  {currency}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {!db && (
        <div
          className="no-print"
          style={{
            textAlign: 'center',
            padding: '40px',
            background: '#fff',
            borderRadius: '8px',
            border: '2px dashed #bdc3c7',
          }}
        >
          <h3 style={{ color: '#2c3e50' }}>
            📥 النظام فارغ! يرجى رفع قاعدة بيانات الفنادق لأول مرة
          </h3>
          <input
            type="file"
            accept=".xlsx"
            onChange={handleFileUpload}
            style={{ ...inputStyle, padding: '15px' }}
          />
        </div>
      )}

      {db &&
        destinations.map((dest, index) => (
          <div
            key={dest.id}
            className="invoice-box page-break"
            style={{
              background: '#fff',
              padding: '20px',
              borderRadius: '8px',
              marginBottom: '20px',
              borderRight: '5px solid #3498db',
              boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
            }}
          >
            <h3
              style={{
                color: '#2980b9',
                marginTop: 0,
                borderBottom: '1px solid #eee',
                paddingBottom: '10px',
              }}
            >
              🏨 المحطة {index + 1} {dest.city ? `- ${dest.city}` : ''}
            </h3>

            <div className="no-print">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '15px',
                  marginBottom: '15px',
                }}
              >
                <select
                  value={dest.country}
                  onChange={(e) =>
                    updateDest(dest.id, 'country', e.target.value)
                  }
                  style={inputStyle}
                >
                  <option value="">-- اختر الدولة --</option>
                  {getUniqueCountries().map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={dest.city}
                  onChange={(e) => updateDest(dest.id, 'city', e.target.value)}
                  disabled={!dest.country}
                  style={inputStyle}
                >
                  <option value="">-- اختر المدينة --</option>
                  {getUniqueCities(dest.country).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '15px',
                  marginBottom: '15px',
                }}
              >
                <select
                  value={dest.hotelId}
                  onChange={(e) =>
                    updateDest(dest.id, 'hotelId', e.target.value)
                  }
                  disabled={!dest.city}
                  style={inputStyle}
                >
                  <option value="">-- اختر الفندق --</option>
                  {db.hotels
                    .filter((h) => h.city === dest.city)
                    .map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                </select>
                <select
                  value={dest.roomId}
                  onChange={(e) =>
                    updateDest(dest.id, 'roomId', e.target.value)
                  }
                  disabled={!dest.hotelId}
                  style={inputStyle}
                >
                  <option value="">-- اختر الغرفة --</option>
                  {db.rooms
                    .filter((r) => r.hotelId === dest.hotelId)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '10px',
                  marginBottom: '15px',
                  background: '#f8f9fa',
                  padding: '10px',
                  borderRadius: '5px',
                }}
              >
                <div>
                  <label style={{ fontSize: '12px', display: 'block' }}>
                    الغرف:
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={dest.roomsCount}
                    onChange={(e) =>
                      updateDest(dest.id, 'roomsCount', e.target.value)
                    }
                    style={{ width: '100%', ...inputStyle }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', display: 'block' }}>
                    البالغين:
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={dest.adults}
                    onChange={(e) =>
                      updateDest(dest.id, 'adults', e.target.value)
                    }
                    style={{ width: '100%', ...inputStyle }}
                  />
                </div>
                {/* 💡 تم التحديث هنا: عند تغيير عدد الأطفال تظهر القوائم المنسدلة للأعمار */}
                <div>
                  <label style={{ fontSize: '12px', display: 'block' }}>
                    الأطفال:
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={dest.childrenCount}
                    onChange={(e) =>
                      handleChildrenCountChange(dest.id, e.target.value)
                    }
                    style={{ width: '100%', ...inputStyle }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', display: 'block' }}>
                    الإشغال:
                  </label>
                  <select
                    value={dest.occupancy}
                    onChange={(e) =>
                      updateDest(dest.id, 'occupancy', e.target.value)
                    }
                    style={{ width: '100%', ...inputStyle }}
                  >
                    <option value="SGL">SGL</option>
                    <option value="DBL">DBL</option>
                    <option value="TRP">TRP</option>
                  </select>
                </div>

                {/* 💡 الذكاء يظهر هنا: القوائم المنسدلة لأعمار الأطفال */}
                {dest.childrenCount > 0 && (
                  <div
                    style={{
                      gridColumn: '1 / -1',
                      display: 'flex',
                      gap: '15px',
                      marginTop: '5px',
                      padding: '10px',
                      background: '#ecf0f1',
                      borderRadius: '5px',
                      borderLeft: '4px solid #f39c12',
                    }}
                  >
                    {dest.childrenAges.map((age, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        <label
                          style={{
                            fontSize: '12px',
                            color: '#2c3e50',
                            fontWeight: 'bold',
                          }}
                        >
                          عمر الطفل {idx + 1}:
                        </label>
                        <select
                          value={age}
                          onChange={(e) =>
                            handleChildAgeChange(dest.id, idx, e.target.value)
                          }
                          style={{
                            padding: '5px',
                            borderRadius: '4px',
                            border: '1px solid #bdc3c7',
                          }}
                        >
                          {[...Array(18).keys()].map((i) => (
                            <option key={i} value={i}>
                              {i} سنة
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div
                style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}
              >
                <input
                  type="date"
                  value={dest.checkIn}
                  onChange={(e) =>
                    updateDest(dest.id, 'checkIn', e.target.value)
                  }
                  style={{ flex: 1, ...inputStyle }}
                />
                <input
                  type="date"
                  value={dest.checkOut}
                  min={dest.checkIn}
                  onChange={(e) =>
                    updateDest(dest.id, 'checkOut', e.target.value)
                  }
                  style={{ flex: 1, ...inputStyle }}
                />
              </div>
            </div>

            <div
              className="print-only"
              style={{
                fontSize: '15px',
                lineHeight: '1.8',
                background: '#f8f9fa',
                padding: '15px',
                borderRadius: '8px',
                borderLeft: '4px solid #3498db',
              }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                }}
              >
                <div>
                  <strong>🏨 الفندق:</strong>{' '}
                  {db.hotels.find((h) => h.id === dest.hotelId)?.name}
                </div>
                <div>
                  <strong>🛏️ نوع الغرفة:</strong>{' '}
                  {db.rooms.find((r) => r.id === dest.roomId)?.name}
                </div>
                <div>
                  <strong>📅 تاريخ الوصول:</strong> {dest.checkIn}
                </div>
                <div>
                  <strong>📅 تاريخ المغادرة:</strong> {dest.checkOut}
                </div>
                <div>
                  <strong>👨‍👩‍👧‍👦 التفاصيل:</strong> {dest.adults} بالغين،{' '}
                  {dest.childrenCount} أطفال{' '}
                  {dest.childrenCount > 0
                    ? `(الأعمار: ${dest.childrenAges.join(', ')})`
                    : ''}
                </div>
                <div>
                  <strong>🔑 عدد الغرف:</strong> {dest.roomsCount} (
                  {dest.occupancy})
                </div>
              </div>
            </div>

            <div
              className="no-print"
              style={{
                background: '#fffcf5',
                padding: '15px',
                borderRadius: '8px',
                border: '1px solid #f1c40f',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}
              >
                <h4 style={{ margin: 0, color: '#d35400' }}>
                  الخدمات الإضافية
                </h4>
                <button
                  onClick={() => addService(dest.id)}
                  disabled={!dest.city}
                  style={{
                    background: '#f39c12',
                    color: '#fff',
                    border: 'none',
                    padding: '5px 10px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                  }}
                >
                  ➕ إضافة خدمة
                </button>
              </div>
              {dest.services.map((srv) => (
                <div
                  key={srv.id}
                  style={{
                    display: 'flex',
                    gap: '10px',
                    marginBottom: '10px',
                    alignItems: 'center',
                  }}
                >
                  <select
                    value={srv.category}
                    onChange={(e) =>
                      updateServiceCategory(dest.id, srv.id, e.target.value)
                    }
                    style={{ flex: 1, ...inputStyle }}
                  >
                    <option value="">-- الفئة --</option>
                    {getServiceCategories(dest.city).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <select
                    value={srv.dbId}
                    onChange={(e) =>
                      handleServiceSelect(dest.id, srv.id, e.target.value)
                    }
                    disabled={!srv.category}
                    style={{ flex: 2, ...inputStyle }}
                  >
                    <option value="">-- الخدمة --</option>
                    {db.services
                      .filter(
                        (s) =>
                          s.city === dest.city &&
                          s.category === srv.category &&
                          s.maxPersons >=
                            parseInt(dest.adults) + parseInt(dest.childrenCount)
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                  {srv.pricingType && (
                    <div style={{ flex: 1 }}>
                      <input
                        type="number"
                        min="1"
                        value={srv.quantity}
                        onChange={(e) => {
                          const newServices = dest.services.map((s) =>
                            s.id === srv.id
                              ? { ...s, quantity: e.target.value }
                              : s
                          );
                          updateDest(dest.id, 'services', newServices);
                        }}
                        style={{ width: '100%', ...inputStyle }}
                        title={
                          srv.pricingType === 'Per_Day'
                            ? 'عدد الأيام'
                            : 'الكمية/العدد'
                        }
                      />
                    </div>
                  )}
                  <button
                    onClick={() => removeService(dest.id, srv.id)}
                    style={{
                      background: '#e74c3c',
                      color: '#fff',
                      border: 'none',
                      padding: '8px',
                      borderRadius: '4px',
                    }}
                  >
                    ✖
                  </button>
                </div>
              ))}
            </div>

            {dest.services.length > 0 && (
              <div className="print-only" style={{ marginTop: '15px' }}>
                <strong
                  style={{
                    color: '#d35400',
                    fontSize: '16px',
                    display: 'block',
                    marginBottom: '8px',
                  }}
                >
                  🚕 الخدمات والتنقلات المرفقة:
                </strong>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '14px',
                  }}
                >
                  <tbody>
                    {dest.services.map((srv, idx) => (
                      <tr
                        key={srv.id}
                        style={{ borderBottom: '1px solid #eee' }}
                      >
                        <td style={{ padding: '8px 5px', width: '5%' }}>
                          {idx + 1}-
                        </td>
                        <td
                          style={{
                            padding: '8px 5px',
                            width: '25%',
                            fontWeight: 'bold',
                          }}
                        >
                          [{srv.category}]
                        </td>
                        <td style={{ padding: '8px 5px', width: '50%' }}>
                          {srv.name}
                        </td>
                        <td
                          style={{
                            padding: '8px 5px',
                            width: '20%',
                            textAlign: 'left',
                            color: '#7f8c8d',
                          }}
                        >
                          (
                          {srv.pricingType === 'Per_Day'
                            ? 'المدة: '
                            : 'العدد: '}{' '}
                          {srv.quantity}{' '}
                          {srv.pricingType === 'Per_Day' ? 'أيام' : ''})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {dest.result && !dest.result.error && (
              <div
                className="no-print"
                style={{
                  marginTop: '15px',
                  padding: '15px',
                  background: '#ecf0f1',
                  borderRadius: '5px',
                  border: '1px solid #bdc3c7',
                }}
              >
                <table style={{ width: '100%', fontSize: '15px' }}>
                  <tbody>
                    <tr>
                      <td>
                        <strong>
                          🏨 تكلفة الفندق ({dest.result.nights} ليالي):
                        </strong>
                      </td>
                      <td style={{ textAlign: 'left' }}>
                        {dest.result.hotelNetLocal.toLocaleString()}{' '}
                        {dest.result.currency}
                      </td>
                    </tr>
                    <tr>
                      <td>
                        <strong>🚕 تكلفة الخدمات الإضافية:</strong>
                      </td>
                      <td style={{ textAlign: 'left' }}>
                        {dest.result.servicesNetLocal.toLocaleString()}{' '}
                        {dest.result.currency}
                      </td>
                    </tr>
                    <tr style={{ borderTop: '2px solid #bdc3c7' }}>
                      <td style={{ paddingTop: '10px' }}>
                        <strong>💰 إجمالي هذه المحطة:</strong>
                      </td>
                      <td
                        style={{
                          textAlign: 'left',
                          paddingTop: '10px',
                          color: '#27ae60',
                          fontWeight: 'bold',
                          fontSize: '18px',
                        }}
                      >
                        {dest.result.destNetLocal.toLocaleString()}{' '}
                        {dest.result.currency}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}

      {db && (
        <div
          className="no-print"
          style={{ display: 'flex', gap: '15px', marginBottom: '20px' }}
        >
          <button
            onClick={addDestination}
            style={{
              flex: 1,
              padding: '15px',
              background: '#34495e',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '16px',
              fontWeight: 'bold',
              cursor: 'pointer',
            }}
          >
            ➕ إضافة محطة جديدة
          </button>
          <button
            onClick={handleCalculateAll}
            style={{
              flex: 1,
              padding: '15px',
              background: '#27ae60',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '16px',
              fontWeight: 'bold',
              cursor: 'pointer',
            }}
          >
            💰 حساب التكلفة الكلية
          </button>
        </div>
      )}

      {isCalculated && (
        <div
          className="invoice-box page-break"
          style={{
            padding: '25px',
            background: '#ecf0f1',
            border: '2px solid #bdc3c7',
            borderRadius: '10px',
            textAlign: 'center',
            marginTop: '30px',
          }}
        >
          <div className="no-print">
            <h3 style={{ color: '#7f8c8d', margin: '0 0 10px 0' }}>
              إجمالي التكلفة الصافية للرحلة: {overallNetUSD.toFixed(2)}{' '}
              {baseCurrency}
            </h3>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                background: '#fff',
                padding: '10px 20px',
                borderRadius: '30px',
                border: '1px solid #ccc',
                margin: '15px 0',
              }}
            >
              <strong style={{ color: '#2c3e50' }}>نسبة الربح %:</strong>
              <input
                type="number"
                value={markupRate}
                onChange={(e) => setMarkupRate(e.target.value)}
                style={{
                  width: '60px',
                  padding: '5px',
                  borderRadius: '5px',
                  border: '1px solid #3498db',
                  fontSize: '16px',
                  textAlign: 'center',
                }}
              />
            </div>
            <hr style={{ borderColor: '#bdc3c7', opacity: 0.5 }} />
          </div>

          <h4
            style={{ margin: '10px 0 0 0', color: '#2c3e50', fontSize: '20px' }}
          >
            الإجمالي الكلي للباقة السياحية
          </h4>
          <h1
            style={{ margin: '5px 0 0 0', fontSize: '42px', color: '#27ae60' }}
          >
            {(overallNetUSD + overallNetUSD * (markupRate / 100)).toFixed(2)}{' '}
            {baseCurrency}
          </h1>
          <p
            className="print-only"
            style={{ fontSize: '14px', color: '#7f8c8d', marginTop: '10px' }}
          >
            * هذا السعر يشمل الإقامة الفندقية والخدمات المذكورة أعلاه فقط.
          </p>

          <button
            className="no-print"
            onClick={() => window.print()}
            style={{
              marginTop: '20px',
              padding: '15px 30px',
              background: '#e74c3c',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '18px',
              fontWeight: 'bold',
              cursor: 'pointer',
              boxShadow: '0 4px 6px rgba(0,0,0,0.2)',
            }}
          >
            🖨️ طباعة الفاتورة أو حفظها PDF
          </button>
        </div>
      )}

      <div className="print-only footer">
        <p
          style={{
            margin: '2px 0',
            fontSize: '14px',
            fontWeight: 'bold',
            color: '#2c3e50',
          }}
        >
          ARCADIA TOURISM COMPANY
        </p>
        <p style={{ margin: '2px 0' }}>🌐 Web: https://www.arcadia-tour.com/</p>
      </div>
    </div>
  );
}
