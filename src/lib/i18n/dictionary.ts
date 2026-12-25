import type { Locale, ServiceType } from "../types";

// UI string dictionary. Page *content* (hero copy, products, team) lives in the
// data layer and is localised there; this covers chrome, labels and buttons.

export interface Dict {
  dir: "rtl" | "ltr";
  langName: string;
  nav: {
    home: string;
    products: string;
    gallery: string;
    team: string;
    services: string;
    reviews: string;
    essays: string;
    book: string;
    contact: string;
  };
  hero: {
    badge: string;
    cta: string;
    secondary: string;
  };
  gallery: {
    eyebrow: string;
    heading: string;
    subheading: string;
  };
  services: {
    eyebrow: string;
    heading: string;
    subheading: string;
    book: string;
    readMore: string;
    readLess: string;
    empty: string;
  };
  essays: {
    eyebrow: string;
    heading: string;
    subheading: string;
    readMore: string;
    close: string;
  };
  products: {
    eyebrow: string;
    heading: string;
    subheading: string;
    viewDetails: string;
    askInStore: string;
    currency: (n: number) => string;
    empty: string;
    categories: Record<string, string>;
  };
  team: {
    eyebrow: string;
  };
  reviews: {
    eyebrow: string;
    heading: string;
    subheading: string;
    empty: string;
  };
  booking: {
    eyebrow: string;
    heading: string;
    subheading: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    emailOptional: string;
    service: string;
    servicePlaceholder: string;
    notes: string;
    notesOptional: string;
    reminderLabel: string;
    reminderSms: string;
    reminderEmail: string;
    submit: string;
    submitHint: string;
    privacyNotice: string;
    privacyLink: string;
    submitting: string;
    successTitle: string;
    successBody: string;
    bookAnother: string;
    cancel: string;
    cancelledTitle: string;
    cancelQ: string;
    cancelYes: string;
    cancelBack: string;
    /* Self-service date change (link in the confirmation SMS/email) */
    change: string;
    changeTitle: string;
    changeCurrent: string;
    changeConfirm: string;
    changedTitle: string;
    changeLimit: string;
    /* Built-in hour system (slot picker) */
    continueToTime: string;
    stepTime: string;
    back: string;
    chooseDay: string;
    chooseHour: string;
    loadingSlots: string;
    noSlotsDay: string;
    noSlotsAtAll: string;
    slotTaken: string;
    tooMany: string;
    formExpired: string;
    yourSlot: string;
    dayNote: string;
    extraHours: string;
    durationLabel: string;
    minutesShort: string;
    closed: string;
    full: string;
    services: Record<ServiceType, string>;
    errors: {
      required: string;
      phone: string;
      email: string;
      generic: string;
    };
  };
  footer: {
    contact: string;
    hours: string;
    address: string;
    follow: string;
    rights: string;
    adminLink: string;
    directions: string;
    privacy: string;
    cookies: string;
    terms: string;
    accessibility: string;
    credit: string;
  };
  /** "Find us" card under the reviews: Google rating + embedded map. */
  location: {
    reviewsCount: (n: number) => string;
    seeOnGoogle: string;
    address: string;
    hours: string;
    phone: string;
    waze: string;
    maps: string;
    book: string;
    mapTitle: string;
  };
  a11y: {
    open: string; title: string; close: string;
    fontSize: string; decrease: string; increase: string;
    contrast: string; grayscale: string; underline: string; reduceMotion: string; reset: string;
    statement: string;
  };
  /** Pause/play control for the auto-scrolling reviews and gallery. */
  carousel: { pause: string; play: string; paused: string };
  /** Localized weekday names, Sunday first (index 0 = Sunday). */
  weekdaysShort: string[];
  weekdaysLong: string[];
  /** Labels for the custom date/time pickers. */
  datePicker: {
    pickDate: string;
    pickTime: string;
    pickDateTime: string;
    today: string;
    clear: string;
    done: string;
    time: string;
  };
  admin: {
    loading: string;
    viewSite: string;
    signOut: string;
    save: string;
    saving: string;
    refresh: string;
    actions: { approve: string; decline: string; add: string; edit: string; delete: string; cancel: string; search: string };
    bulk: { selected: string; deleteSelected: string; confirm: string; deleted: string };
    nav: { overview: string; appointments: string; schedule: string; vacation: string; activity: string; accessLog: string; users: string; tests: string; queueTypes: string; products: string; content: string; sections: string; settings: string };
    tests: {
      title: string;
      subtitle: string;
      newFolder: string;
      folder: string;
      date: string;
      firstName: string;
      lastName: string;
      idNumber: string;
      birthDate: string;
      notes: string;
      none: string;
      saved: string;
      print: string;
      deleteWarn: string;
      required: string;
      back: string;
      searchHint: string;
      examsCol: string;
      examsTitle: string;
      addTest: string;
      testWord: string;
      testName: string;
      testDate: string;
      results: string;
      addResult: string;
      resultLabel: string;
      noExams: string;
      saveFolder: string;
      deleteTestWarn: string;
      printSelected: string;
      printAll: string;
      saveFirst: string;
      import: string;
      importHint: string;
      importing: string;
      importFound: string;
      importAll: string;
      importDone: string;
      importFail: string;
      importNone: string;
    };
    schedule: {
      title: string;
      subtitle: string;
      openingTitle: string;
      openingHint: string;
      addRule: string;
      daysLabel: string;
      start: string;
      end: string;
      windowLabel: string;
      windowHint: string;
      durationsTitle: string;
      durationsHint: string;
      minutes: string;
      footerNote: string;
      noRules: string;
      invalidRule: string;
      noteLabel: string;
      noteHint: string;
      saved: string;
      extraTitle: string;
      extraHint: string;
      addExtra: string;
      dateLabel: string;
      noExtra: string;
      regularHours: string;
      regularClosed: string;
      inVacation: string;
      fromDate: string;
      insideRegular: string;
      invalidExtra: string;
      extraNoteHint: string;
    };
    vacation: {
      title: string;
      subtitle: string;
      addRange: string;
      start: string;
      end: string;
      note: string;
      notePlaceholder: string;
      noRanges: string;
      invalidRange: string;
      saved: string;
    };
    activity: {
      title: string;
      subtitle: string;
      empty: string;
      loadError: string;
      refresh: string;
      type: { booked: string; cancelled: string; rescheduled: string; approved: string; declined: string };
      by: { customer: string; admin: string };
      service: string;
      phone: string;
      email: string;
      time: string;
      previousTime: string;
      reason: string;
    };
    accessLog: {
      title: string;
      subtitle: string;
      empty: string;
      loadError: string;
      refresh: string;
      period: string;
      days: string;
      time: string;
      action: string;
      folder: string;
      count: string;
      ip: string;
      allFolders: string;
      admin: string;
      actions: { read: string; write: string; delete: string; import: string; backup: string };
    };
    signedInAs: string;
    users: {
      title: string;
      subtitle: string;
      ownerNote: string;
      empty: string;
      loadError: string;
      name: string;
      email: string;
      password: string;
      passwordHint: string;
      add: string;
      adding: string;
      added: string;
      remove: string;
      removeConfirm: string;
      removed: string;
      addedBy: string;
      errors: { invalid_name: string; invalid_email: string; too_short: string; too_common: string; exists: string; too_many: string };
    };
    settings: {
      title: string;
      subtitle: string;
      current: string;
      newPass: string;
      confirm: string;
      save: string;
      saved: string;
      mismatch: string;
      tooShort: string;
      tooCommon: string;
      wrongCurrent: string;
    };
    photos: {
      title: string;
      intro: string;
      unsupported: string;
      useThis: string;
      oneDriveHelp: string;
      hereOn: string;
      folder: string;
      allowAccess: string;
      notSetUp: string;
      elsewhere: (label: string) => string;
      repairWarn: string;
      pairedToast: string;
      pairFail: string;
      ownerOnly: string;
      section: string;
      add: string;
      addMany: string;
      drop: string;
      sending: string;
      sent: string;
      needPair: string;
      onClinic: (n: number) => string;
      waiting: (n: number) => string;
      none: string;
      remove: string;
      removeConfirm: string;
      close: string;
      saving: string;
      savedN: (n: number) => string;
      notImage: string;
      sendFail: string;
      tooBig: string;
      missingFile: string;
      accessBanner: string;
      reload: string;
    };
    twoFactor: {
      title: string;
      intro: string;
      unavailable: string;
      start: string;
      addKey: string;
      keyLabel: string;
      openApp: string;
      codeLabel: string;
      confirm: string;
      backupTitle: string;
      backupNote: string;
      on: string;
      backupLeft: string;
      disable: string;
      disableNote: string;
      passwordLabel: string;
      wrong: string;
      locked: string;
      enabledToast: string;
      disabledToast: string;
      resetUser: string;
      resetConfirm: string;
      resetDone: string;
      loginCode: string;
      loginCodeHint: string;
      error: string;
    };
    login: {
      title: string;
      subtitle: string;
      emailLabel: string;
      emailHint: string;
      passwordLabel: string;
      signIn: string;
      signingIn: string;
      wrong: string;
      locked: string;
      error: string;
      demo: string;
      showPassword: string;
      hidePassword: string;
    };
    titles: {
      overview: string;
      overviewSub: string;
      appointments: string;
      appointmentsSub: string;
      queueTypes: string;
      queueTypesSub: string;
      products: string;
      productsSub: string;
      content: string;
      contentSub: string;
    };
    contentTabs: { hero: string; gallery: string; team: string; services: string; reviews: string; essays: string; blocks: string; footer: string; backgrounds: string; layout: string };
    essay: { subtitle: string; titleField: string; bodyField: string; add: string; remove: string; none: string; galleryHint: string };
    bg: { subtitle: string };
    preview: { label: string };
    toasts: { saved: string; saveError: string };
    imageUpload: { upload: string; replace: string; remove: string; uploading: string; failed: string };
    positioner: { label: string; hint: string; reset: string; frameShape: string; align: string };
    sections: { subtitle: string; tip: string; shown: string; hidden: string; showHint: string; hideHint: string; moveUp: string; moveDown: string };
    prod: {
      colImage: string;
      colName: string;
      colCategory: string;
      colPrice: string;
      colActions: string;
      none: string;
      addTitle: string;
      editTitle: string;
      nameLabel: string;
      descLabel: string;
      priceLabel: string;
      priceHint: string;
      categoryLabel: string;
      saveProduct: string;
      deleteTitle: string;
      deleteConfirmPre: string;
      deleteConfirmPost: string;
      nameRequired: string;
      updated: string;
      added: string;
      saveError: string;
      deleted: string;
      deleteError: string;
    };
    reviews: {
      subtitle: string;
      author: string;
      rating: string;
      text: string;
      date: string;
      datePlaceholder: string;
      add: string;
      remove: string;
      none: string;
      googleTitle: string;
      googleHelp: string;
      placeId: string;
      placeIdHint: string;
      showGoogle: string;
      typed: string;
      googlePhoto: string;
      googlePhotoHint: string;
      visible: string;
      pending: string;
      ratingTitle: string;
      ratingHint: string;
      ratingValue: string;
      ratingCount: string;
    };
    status: { pending: string; approved: string; declined: string; allStatuses: string; allServices: string };
    gallery: { add: string; empty: string; caption: string };
    fields: {
      headline: string;
      subtitle: string;
      body: string;
      sectionHeading: string;
      sectionDescription: string;
      teamMembers: string;
      addMember: string;
      removeMember: string;
      memberName: string;
      memberTitle: string;
      memberSpecialty: string;
      phone: string;
      email: string;
      address: string;
      hours: string;
      hoursAuto: string;
      socialLinks: string;
      addLink: string;
      linkLabel: string;
      previewLanguage: string;
      visibleOnSite: string;
    };
    svc: {
      order: string;
      nameCol: string;
      visible: string;
      none: string;
      addTitle: string;
      editTitle: string;
      name: string;
      description: string;
      show: string;
      deleteTitle: string;
      deleteWarn: string;
      gallery: string;
      galleryHint: string;
      addPhoto: string;
      detailBg: string;
      detailBgHint: string;
      cover: string;
      coverHint: string;
      setCover: string;
    };
    overview: { total: string; thisMonth: string; latest: string; viewAll: string; none: string };
    queue: {
      booked: string;
      customer: string;
      phone: string;
      service: string;
      appointment: string;
      status: string;
      actions: string;
      none: string;
      details: string;
      name: string;
      email: string;
      reminderBy: string;
      notes: string;
      notified: string;
      duration: string;
      viewList: string;
      viewGrid: string;
      more: string;
      dayNone: string;
      setTime: string;
      setTimeDesc: string;
      dateTime: string;
      dateTimeHint: string;
    };
  };
}

const services_he: Record<ServiceType, string> = {
  eye_test: "בדיקת עיניים",
  glasses: "קניית משקפיים",
  consultation: "ייעוץ",
  repair: "תיקון / התאמה",
};
const services_en: Record<ServiceType, string> = {
  eye_test: "Eye Test",
  glasses: "Glasses Purchase",
  consultation: "Consultation",
  repair: "Repair / Adjustment",
};
const services_ru: Record<ServiceType, string> = {
  eye_test: "Проверка зрения",
  glasses: "Покупка очков",
  consultation: "Консультация",
  repair: "Ремонт / подгонка",
};

const categories_he = { all: "הכל", optical: "אופטיות", sun: "שמש", kids: "ילדים", contact: "עדשות מגע" };
const categories_en = { all: "All", optical: "Optical", sun: "Sun", kids: "Kids", contact: "Contacts" };
const categories_ru = { all: "Все", optical: "Оптические", sun: "Солнце", kids: "Детские", contact: "Линзы" };

export const dictionaries: Record<Locale, Dict> = {
  he: {
    dir: "rtl",
    langName: "עברית",
    nav: { home: "מי אנחנו", products: "המוצרים שלנו", gallery: "גלריה", team: "האופטומטריסטים", services: "השירותים שלנו", reviews: "ביקורות", essays: "מאמרים", book: "קביעת תור", contact: "צור קשר" },
    hero: { badge: "ברוכים הבאים ל-MEDOPTIC", cta: "קביעת תור עכשיו", secondary: "לגלריה" },
    gallery: { eyebrow: "הצצה אלינו", heading: "גלריה", subheading: "רגעים, מוצרים והאווירה אצלנו בחנות." },
    services: { eyebrow: "מה אנחנו מציעים", heading: "השירותים שלנו", subheading: "בחרו את השירות המתאים לכם וקבעו תור בקלות.", book: "קביעת תור", readMore: "קרא עוד", readLess: "הצג פחות", empty: "אין שירותים זמינים כרגע." },
    essays: { eyebrow: "קריאה מומלצת", heading: "מאמרים", subheading: "מידע וטיפים מהצוות שלנו על בריאות העיניים.", readMore: "לקריאת המאמר", close: "סגירה" },
    products: {
      eyebrow: "הקולקציה שלנו",
      heading: "המוצרים שלנו",
      subheading: "מבחר מסגרות ועדשות נבחרות, לכל סגנון ולכל גיל.",
      viewDetails: "לפרטים",
      askInStore: "לפרטים בחנות",
      currency: (n) => `₪${n.toLocaleString("he-IL")}`,
      empty: "אין מוצרים להצגה כרגע.",
      categories: categories_he,
    },
    team: { eyebrow: "הצוות המקצועי" },
    reviews: {
      eyebrow: "מה הלקוחות אומרים",
      heading: "ביקורות",
      subheading: "לקוחות מספרים על החוויה שלהם ב-MEDOPTIC.",
      empty: "עדיין אין ביקורות. נשמח אם תשתפו את החוויה שלכם!",
    },
    booking: {
      eyebrow: "נשמח לראות אתכם",
      heading: "קביעת תור",
      subheading: "השאירו פרטים ונחזור אליכם לאישור התור בהקדם.",
      firstName: "שם פרטי",
      lastName: "שם משפחה",
      phone: "טלפון",
      email: "אימייל",
      emailOptional: "אימייל (לא חובה)",
      service: "סוג השירות",
      servicePlaceholder: "בחרו שירות",
      notes: "הערות",
      notesOptional: "הערות (לא חובה)",
      reminderLabel: "איך לשלוח לכם תזכורת? (אפשר לבחור בשניהם)",
      reminderSms: "ב-SMS",
      reminderEmail: "באימייל",
      submit: "אישור וקביעת התור",
      submitHint: "בחרו יום ושעה — והתור שלכם נקבע מיד.",
      privacyNotice: "הפרטים שתמסרו ישמשו לקביעת התור ולתזכורות בלבד. מסירתם אינה חובה, אך בלעדיהם לא נוכל לקבוע תור. פרטים נוספים ב",
      privacyLink: "מדיניות הפרטיות",
      submitting: "קובע את התור…",
      successTitle: "התור נקבע!",
      successBody: "שלחנו לכם אישור, ונזכיר לכם יום לפני התור.",
      bookAnother: "קביעת תור נוסף",
      cancel: "ביטול התור",
      cancelledTitle: "התור בוטל",
      cancelQ: "לבטל את התור הזה?",
      cancelYes: "כן, ביטול התור",
      cancelBack: "חזרה לאתר",
      change: "שינוי מועד",
      changeTitle: "בחירת מועד חדש",
      changeCurrent: "המועד הנוכחי",
      changeConfirm: "אישור המועד החדש",
      changedTitle: "המועד עודכן!",
      changeLimit: "לא ניתן לשנות את התור שוב דרך האתר. לשינוי חייגו אלינו.",
      continueToTime: "המשך לבחירת יום ושעה",
      stepTime: "בחירת יום ושעה",
      back: "חזרה לפרטים",
      chooseDay: "באיזה יום נוח לכם?",
      chooseHour: "באיזו שעה?",
      loadingSlots: "טוען שעות פנויות…",
      noSlotsDay: "אין שעות פנויות ביום זה",
      noSlotsAtAll: "אין כרגע תורים פנויים. חייגו אלינו ונשמח לעזור.",
      slotTaken: "השעה הזו נתפסה הרגע — בחרו שעה אחרת.",
      tooMany: "כבר יש מספר תורים פעילים על מספר הטלפון הזה. לתיאום נוסף חייגו אלינו.",
      formExpired: "הדף היה פתוח זמן רב. רעננו את הדף ונסו שוב.",
      yourSlot: "התור שלכם",
      dayNote: "הערה ליום זה",
      extraHours: "שעות פתיחה נוספות",
      durationLabel: "משך התור",
      minutesShort: "דק׳",
      closed: "סגור",
      full: "מלא",
      services: services_he,
      errors: {
        required: "שדה חובה",
        phone: "מספר טלפון לא תקין",
        email: "כתובת אימייל לא תקינה",
        generic: "אירעה שגיאה. נסו שוב.",
      },
    },
    footer: {
      contact: "צור קשר",
      hours: "שעות פעילות",
      address: "כתובת",
      follow: "עקבו אחרינו",
      rights: "כל הזכויות שמורות.",
      adminLink: "ניהול",
      directions: "ניווט עם Waze",
      privacy: "מדיניות פרטיות",
      cookies: "מדיניות עוגיות",
      terms: "תנאי שימוש",
      accessibility: "הצהרת נגישות",
      credit: "פותח על ידי",
    },
    location: {
      reviewsCount: (n) => `${n.toLocaleString("he-IL")} ביקורות`,
      seeOnGoogle: "לכל הביקורות בגוגל",
      address: "כתובת",
      hours: "שעות פעילות",
      phone: "טלפון",
      waze: "Waze",
      maps: "Google Maps",
      book: "קביעת תור",
      mapTitle: "מפת הגעה ל-MEDOPTIC",
    },
    a11y: {
      open: "פתיחת תפריט נגישות", title: "נגישות", close: "סגירה",
      fontSize: "גודל טקסט", decrease: "הקטנת טקסט", increase: "הגדלת טקסט",
      contrast: "ניגודיות גבוהה", grayscale: "גווני אפור", underline: "הדגשת קישורים", reduceMotion: "עצירת אנימציות", reset: "איפוס הגדרות",
      statement: "הצהרת נגישות",
    },
    carousel: { pause: "עצירת הגלילה", play: "המשך גלילה", paused: "מושהה · לחצו להמשך" },
    weekdaysShort: ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"],
    weekdaysLong: ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"],
    datePicker: {
      pickDate: "בחירת תאריך",
      pickTime: "בחירת שעה",
      pickDateTime: "בחירת תאריך ושעה",
      today: "היום",
      clear: "ניקוי",
      done: "אישור",
      time: "שעה",
    },
    admin: {
      loading: "טוען…",
      viewSite: "צפייה באתר",
      signOut: "התנתקות",
      save: "שמירת שינויים",
      saving: "שומר…",
      refresh: "רענון",
      actions: { approve: "אישור", decline: "דחייה", add: "הוספה", edit: "עריכה", delete: "מחיקה", cancel: "ביטול", search: "חיפוש" },
      bulk: { selected: "נבחרו", deleteSelected: "מחיקת הנבחרים", confirm: "למחוק את הפריטים שנבחרו? הפעולה אינה הפיכה.", deleted: "פריטים נמחקו" },
      nav: { overview: "סקירה", appointments: "תורים", schedule: "יומן ושעות", vacation: "חופשה", activity: "יומן פעילות", accessLog: "יומן גישה למטופלים", users: "משתמשי ניהול", tests: "מרשמים", queueTypes: "סוגי תורים", products: "מוצרים", content: "תוכן", sections: "מקטעים", settings: "הגדרות" },
      tests: {
        title: "תיקיות מטופלים ומרשמים",
        subtitle: "לכל מטופל תיקייה עם כל הבדיקות שלו. חיפוש לפי שם או תעודת זהות.",
        newFolder: "תיקייה חדשה",
        folder: "תיקייה",
        date: "תאריך",
        firstName: "שם פרטי",
        lastName: "שם משפחה",
        idNumber: "תעודת זהות",
        birthDate: "תאריך לידה",
        notes: "הערות",
        none: "אין עדיין תיקיות. צרו תיקייה חדשה או ייבאו מקובץ.",
        saved: "נשמר",
        print: "הדפסה / PDF",
        deleteWarn: "למחוק את התיקייה וכל הבדיקות שבה? הפעולה אינה הפיכה.",
        required: "יש למלא שם פרטי, שם משפחה ותעודת זהות.",
        back: "חזרה לרשימה",
        searchHint: "חיפוש לפי שם או תעודת זהות…",
        examsCol: "בדיקות",
        examsTitle: "בדיקות",
        addTest: "בדיקה חדשה",
        testWord: "בדיקה",
        testName: "שם הבדיקה (לא חובה)",
        testDate: "תאריך הבדיקה",
        results: "תוצאות",
        addResult: "הוספת תוצאה",
        resultLabel: "כותרת (לא חובה)",
        noExams: "אין בדיקות בתיקייה. הוסיפו בדיקה.",
        saveFolder: "שמירת התיקייה",
        deleteTestWarn: "למחוק את הבדיקה הזו?",
        printSelected: "הדפסת הנבחרות",
        printAll: "הדפסת כל הבדיקות",
        saveFirst: "שמרו את התיקייה כדי להדפיס.",
        import: "ייבוא מקובץ",
        importHint: "PowerPoint (pptx), Excel (xlsx), CSV או Access (accdb) — המערכת מזהה את הנתונים, מקבצת לפי תעודת זהות ומציגה לאישור.",
        importing: "קורא את הקובץ…",
        importFound: "תיקיות זוהו בקובץ. בדקו את הרשימה, בטלו סימון של תיקיות לא נכונות, ואשרו:",
        importAll: "ייבוא הנבחרות",
        importDone: "תיקיות יובאו בהצלחה",
        importFail: "לא הצלחנו לקרוא את הקובץ. ודאו שזה pptx / xlsx / csv / accdb.",
        importNone: "לא זוהו נתוני בדיקות בקובץ.",
      },
      schedule: {
        title: "יומן ושעות פתיחה",
        subtitle: "הגדירו מתי אפשר לקבוע תורים — הלקוחות יראו רק שעות פנויות.",
        openingTitle: "שעות פתיחה",
        openingHint: "בחרו ימים וטווח שעות. אפשר להוסיף כמה שורות (למשל שישי בנפרד).",
        addRule: "הוספת שורה",
        daysLabel: "ימים",
        start: "משעה",
        end: "עד שעה",
        windowLabel: "כמה ימים קדימה אפשר לקבוע תור",
        windowHint: "לקוחות יוכלו לבחור מועד רק בטווח הזה.",
        durationsTitle: "משך תור לכל שירות",
        durationsHint: "כמה דקות תופס כל תור — המערכת שומרת את הזמן הזה אוטומטית ביומן.",
        minutes: "דקות",
        footerNote: "שעות הפתיחה מתעדכנות אוטומטית בתחתית האתר (הפוטר).",
        noRules: "אין שעות פתיחה מוגדרות — הוסיפו שורה כדי שלקוחות יוכלו לקבוע תור.",
        invalidRule: "בכל שורה יש לבחור לפחות יום אחד ושעת התחלה מוקדמת משעת הסיום.",
        noteLabel: "הערה ללקוחות (לא חובה)",
        noteHint: "מוצגת ליד הימים האלה בכל מקום שבו מופיעות שעות הפתיחה, וגם ביומן קביעת התור. מספיק לכתוב בעברית — ההערה תוצג בכל השפות עד שתתרגמו. למשל: ״הפסקת צהריים 13:00–14:00״.",
        saved: "היומן נשמר",
        extraTitle: "שעות נוספות בתאריך מסוים",
        extraHint: "פותחים תורים ביום מסוים גם מעבר לשעות הפתיחה, למשל בערב חג או בשבת אחת. היום ממשיך לפי שעות הפתיחה הרגילות, והשעות כאן מתווספות להן.",
        addExtra: "הוספת תאריך",
        dateLabel: "תאריך",
        noExtra: "אין שעות נוספות. כל הימים לפי שעות הפתיחה.",
        regularHours: "שעות רגילות ביום זה: {hours}",
        regularClosed: "ביום זה בדרך כלל סגור, אז אלה יהיו השעות היחידות בו.",
        inVacation: "התאריך בתוך חופשה, ולכן היום יישאר סגור עד שתסירו את החופשה.",
        fromDate: "לקוחות יראו את התאריך הזה החל מ־{date}, כשייכנס לחלון קביעת התורים.",
        insideRegular: "השעות האלה כבר בתוך שעות הפתיחה הרגילות.",
        invalidExtra: "בכל תאריך נוסף צריך לבחור תאריך מהיום והלאה, ושעת התחלה מוקדמת משעת הסיום.",
        extraNoteHint: "מוצגת בתאריך הזה ביומן קביעת התור ומתחת לשעות הפתיחה.",
      },
      vacation: {
        title: "חופשה וסגירות",
        subtitle: "בחרו טווחי תאריכים שבהם לא ניתן לקבוע תור — הימים האלה ייסגרו אוטומטית ללקוחות.",
        addRange: "הוספת טווח",
        start: "מתאריך",
        end: "עד תאריך",
        note: "הערה (לשימוש פנימי)",
        notePlaceholder: "לדוגמה: חופשת קיץ",
        noRanges: "אין ימי חופשה מוגדרים.",
        invalidRange: "בכל טווח יש לבחור תאריך התחלה ותאריך סיום, כשההתחלה לא מאוחרת מהסיום.",
        saved: "החופשה נשמרה",
      },
      activity: {
        title: "יומן פעילות",
        subtitle: "כל פעולה שקרתה בתורים — מי הזמין, מי ביטל, מתי ומה בדיוק קרה.",
        empty: "אין עדיין פעילות רשומה.",
        loadError: "טעינת היומן נכשלה.",
        refresh: "רענון",
        type: { booked: "תור נקבע", cancelled: "תור בוטל", rescheduled: "תור שונה", approved: "תור אושר", declined: "תור נדחה" },
        by: { customer: "הלקוח/ה", admin: "הצוות" },
        service: "שירות",
        phone: "טלפון",
        email: "אימייל",
        time: "מועד",
        previousTime: "מועד קודם",
        reason: "סיבה",
      },
      accessLog: {
        title: "יומן גישה למטופלים",
        subtitle: "כל קריאה, שמירה, מחיקה, ייבוא וגיבוי של תיקי מטופלים. נרשמים זמן, פעולה ומזהה תיק — לעולם לא תוכן.",
        empty: "אין רישומים בתקופה זו.",
        loadError: "טעינת היומן נכשלה.",
        refresh: "רענון",
        period: "תקופה",
        days: "ימים",
        time: "זמן",
        action: "פעולה",
        folder: "תיק",
        count: "כמות",
        ip: "כתובת IP",
        allFolders: "מספר תיקים",
        admin: "מנהל",
        actions: { read: "צפייה", write: "שמירה", delete: "מחיקה", import: "ייבוא", backup: "גיבוי" },
      },
      signedInAs: "מחובר כ-",
      users: {
        title: "משתמשי ניהול",
        subtitle: "לכל אדם בצוות כניסה משלו, כך שביומן הגישה למטופלים נרשם מי עשה מה. רק הבעלים יכול להוסיף ולהסיר משתמשים.",
        ownerNote: "הבעלים הוא הכניסה הקיימת עם סיסמת הניהול (בלי אימייל). שינוי סיסמה מסיים רק את ההתחברויות של אותו משתמש.",
        empty: "אין עדיין משתמשי ניהול נוספים.",
        loadError: "טעינת המשתמשים נכשלה.",
        name: "שם",
        email: "אימייל",
        password: "סיסמה ראשונית (לפחות 10 תווים)",
        passwordHint: "מסרו את הסיסמה לאדם בנפרד. הוא יכול להחליף אותה בהגדרות.",
        add: "הוספת משתמש",
        adding: "מוסיף…",
        added: "המשתמש נוסף",
        remove: "הסרה",
        removeConfirm: "להסיר את המשתמש? הוא ינותק מיד.",
        removed: "המשתמש הוסר",
        addedBy: "נוסף על ידי",
        errors: { invalid_name: "יש להזין שם.", invalid_email: "כתובת אימייל לא תקינה.", too_short: "הסיסמה קצרה מדי (לפחות 10 תווים).", too_common: "הסיסמה קלה מדי לניחוש (סיסמה נפוצה, רצף או מילה כמו medoptic). בחרו סיסמה אחרת.", exists: "כבר קיים משתמש עם האימייל הזה.", too_many: "הגעתם למספר המשתמשים המרבי." },
      },
      settings: {
        title: "הגדרות",
        subtitle: "שינוי סיסמת הניהול.",
        current: "סיסמה נוכחית",
        newPass: "סיסמה חדשה",
        confirm: "אישור סיסמה",
        save: "עדכון סיסמה",
        saved: "הסיסמה עודכנה",
        mismatch: "הסיסמאות אינן תואמות",
        tooShort: "הסיסמה קצרה מדי (לפחות 10 תווים)",
        tooCommon: "הסיסמה קלה מדי לניחוש (סיסמה נפוצה, רצף או מילה כמו medoptic). בחרו סיסמה אחרת.",
        wrongCurrent: "הסיסמה הנוכחית שגויה",
      },
      photos: {
        title: "תמונות במחשב הזה",
        intro: "התמונות נשמרות בתיקייה במחשב המרפאה בלבד, ולא בשרת. הטלפון שולח אותן מוצפנות, והמחשב הזה פותח ושומר אותן.",
        unsupported: "יש להשתמש ב-Chrome או ב-Edge במחשב המרפאה",
        useThis: "להשתמש במחשב הזה לתמונות",
        oneDriveHelp: "בחרו תיקייה בתוך OneDrive כדי שהתמונות יגובו אוטומטית.",
        hereOn: "המחשב הזה שומר את התמונות",
        folder: "תיקייה",
        allowAccess: "לאפשר גישה לתיקיית התמונות",
        notSetUp: "עדיין לא הוגדר מחשב לתמונות.",
        elsewhere: (label) => `התמונות נשמרות במחשב אחר: ${label}`,
        repairWarn: "תמונות שעדיין ממתינות למחשב הקודם יאבדו. להמשיך?",
        pairedToast: "המחשב הזה שומר מעכשיו את התמונות",
        pairFail: "לא הצלחנו להגדיר את המחשב",
        ownerOnly: "רק הבעלים יכול להגדיר את מחשב התמונות.",
        section: "תמונות",
        add: "הוספת תמונה",
        addMany: "הוספת תמונות",
        drop: "או גררו תמונות לכאן",
        sending: "שולח…",
        sent: "נשלח למחשב המרפאה ✓ (יופיע שם כשהמחשב דלוק)",
        needPair: "הבעלים צריך קודם להגדיר את מחשב המרפאה (הגדרות ← תמונות במחשב הזה).",
        onClinic: (n) => (n === 1 ? "תמונה אחת במחשב המרפאה" : `${n} תמונות במחשב המרפאה`),
        waiting: (n) => (n === 1 ? "אחת ממתינה לשמירה" : `${n} ממתינות לשמירה`),
        none: "אין עדיין תמונות.",
        remove: "מחיקה",
        removeConfirm: "למחוק את התמונה? הקובץ יימחק מהמחשב.",
        close: "סגירה",
        saving: "שומר…",
        savedN: (n) => `${n} תמונות נשמרו במחשב`,
        notImage: "הקובץ הזה אינו תמונה",
        sendFail: "לא הצלחנו לשלוח את התמונה",
        tooBig: "התמונה גדולה מדי",
        missingFile: "קובץ התמונה לא נמצא במחשב הזה",
        accessBanner: "כדי לשמור תמונות, יש לאפשר גישה לתיקיית התמונות.",
        reload: "רענון",
      },
      twoFactor: {
        title: "אימות דו-שלבי",
        intro: "שלב שני בכניסה: קוד מאפליקציית אימות בטלפון. ההפעלה היא לחשבון שלכם בלבד; ללא הפעלה הכניסה נשארת כמו היום.",
        unavailable: "אימות דו-שלבי אינו זמין כרגע (חסר סוד בהגדרות השרת).",
        start: "הפעלה",
        addKey: "הוסיפו את המפתח לאפליקציית האימות (או פתחו את הקישור בטלפון), ואז הקלידו את הקוד בן 6 הספרות.",
        keyLabel: "מפתח",
        openApp: "פתיחה באפליקציה",
        codeLabel: "קוד",
        confirm: "אישור והפעלה",
        backupTitle: "קודי גיבוי",
        backupNote: "שמרו אותם במקום בטוח. כל קוד עובד פעם אחת ואינו מוצג שוב.",
        on: "אימות דו-שלבי פעיל.",
        backupLeft: "קודי גיבוי שנותרו:",
        disable: "כיבוי",
        disableNote: "לכיבוי יש להזין את הסיסמה ואת קוד האימות הנוכחי (או קוד גיבוי).",
        passwordLabel: "סיסמה",
        wrong: "הסיסמה או הקוד שגויים.",
        locked: "יותר מדי ניסיונות. נסו שוב מאוחר יותר.",
        enabledToast: "האימות הדו-שלבי הופעל",
        disabledToast: "האימות הדו-שלבי כובה",
        resetUser: "איפוס אימות דו-שלבי",
        resetConfirm: "לאפס את האימות הדו-שלבי של המשתמש? המשתמש יתנתק.",
        resetDone: "האימות הדו-שלבי אופס",
        loginCode: "קוד אימות",
        loginCodeHint: "קוד בן 6 ספרות מהאפליקציה, או קוד גיבוי.",
        error: "משהו השתבש. נסו שוב.",
      },
      login: {
        title: "כניסת מנהל",
        subtitle: "הזינו את סיסמת המנהל כדי להמשיך.",
        emailLabel: "אימייל (למשתמשי ניהול בלבד)",
        emailHint: "השאירו ריק לכניסה עם סיסמת הבעלים.",
        passwordLabel: "סיסמה",
        signIn: "כניסה",
        signingIn: "מתחבר…",
        wrong: "סיסמה שגויה. נסו שוב.",
        locked: "יותר מדי ניסיונות. נסו שוב מאוחר יותר.",
        error: "משהו השתבש. נסו שוב.",
        demo: "סיסמת הדגמה:",
        showPassword: "הצגת הסיסמה",
        hidePassword: "הסתרת הסיסמה",
      },
      titles: {
        overview: "לוח בקרה",
        overviewSub: "סקירה של התורים והקטלוג.",
        appointments: "תורים",
        appointmentsSub: "צפייה, אישור או דחייה של בקשות לתור.",
        queueTypes: "סוגי תורים",
        queueTypesSub: "השירותים שהלקוחות יכולים לבחור. מופיעים בטופס קביעת התור ובסינון.",
        products: "מוצרים",
        productsSub: "פריטים אלה מופיעים בגלריית המוצרים באתר.",
        content: "תוכן",
        contentSub: "עריכת טקסט, גופנים ותמונות. התצוגה מתעדכנת תוך כדי; השינויים נשמרים בלחיצה.",
      },
      contentTabs: { hero: "מי אנחנו", gallery: "גלריה", team: "אופטומטריסטים", services: "שירותים", reviews: "ביקורות", essays: "מאמרים", blocks: "בלוקים", footer: "כותרת תחתונה", backgrounds: "רקעים", layout: "סדר" },
      essay: { subtitle: "המאמרים מוצגים ככרטיסים, כמו השירותים; בלחיצה נפתח המאמר המלא.", titleField: "כותרת", bodyField: "טקסט", add: "הוספת מאמר", remove: "הסרה", none: "אין מאמרים עדיין.", galleryHint: "מוצגות כקרוסלה במסך המלא של המאמר" },
      bg: { subtitle: "העלו תמונת רקע לכל מקטע. התמונה תופיע מטושטשת מאחורי התוכן." },
      preview: { label: "תצוגה חיה — מתעדכנת בעת שמירה" },
      toasts: { saved: "נשמר — באתר עכשיו", saveError: "השמירה נכשלה" },
      imageUpload: { upload: "העלאת תמונה", replace: "החלפת תמונה", remove: "הסרה", uploading: "מעלה…", failed: "ההעלאה נכשלה" },
      positioner: { label: "מיקום התמונה", hint: "גררו את התמונה כדי למסגר אותה", reset: "איפוס", frameShape: "צורת המסגרת:", align: "יישור:" },
      sections: {
        subtitle: "הצגה/הסתרה של מקטעים ושינוי הסדר. זה משפיע גם על העמוד וגם על לשוניות הניווט.",
        tip: "טיפ: הסתרת קביעת תור או צור קשר מסירה מהאתר את טופס קביעת התור / פרטי הקשר — בדרך כלל כדאי להשאיר אותם מוצגים.",
        shown: "מוצג",
        hidden: "מוסתר",
        showHint: "מוסתר — לחצו כדי להציג",
        hideHint: "מוצג — לחצו כדי להסתיר",
        moveUp: "העברה למעלה",
        moveDown: "העברה למטה",
      },
      prod: {
        colImage: "תמונה",
        colName: "שם",
        colCategory: "קטגוריה",
        colPrice: "מחיר",
        colActions: "פעולות",
        none: "אין מוצרים עדיין.",
        addTitle: "הוספת מוצר",
        editTitle: "עריכת מוצר",
        nameLabel: "שם",
        descLabel: "תיאור",
        priceLabel: "מחיר (₪)",
        priceHint: "0 = \"לפרטים בחנות\"",
        categoryLabel: "קטגוריה",
        saveProduct: "שמירת מוצר",
        deleteTitle: "מחיקת מוצר",
        deleteConfirmPre: "למחוק את ",
        deleteConfirmPost: "? לא ניתן לבטל פעולה זו.",
        nameRequired: "נא להזין שם מוצר",
        updated: "המוצר עודכן",
        added: "המוצר נוסף",
        saveError: "שמירת המוצר נכשלה",
        deleted: "המוצר נמחק",
        deleteError: "מחיקת המוצר נכשלה",
      },
      reviews: {
        subtitle: "הוסיפו ביקורות לקוחות ידנית, או חברו את גוגל כדי למשוך ביקורות אוטומטית.",
        author: "שם הלקוח",
        rating: "דירוג (כוכבים)",
        text: "תוכן הביקורת",
        date: "תאריך",
        datePlaceholder: "למשל: מאי 2026",
        add: "הוספת ביקורת",
        remove: "הסרה",
        none: "אין ביקורות ידניות עדיין.",
        googleTitle: "ביקורות מגוגל (אוטומטי)",
        googleHelp: "כדי למשוך ביקורות מגוגל צריך מפתח API (משתנה הסביבה GOOGLE_PLACES_API_KEY) ומזהה מקום (Place ID).",
        placeId: "Google Place ID",
        placeIdHint: "מצאו את ה-Place ID של ‏‎מדאופטיק‏ Medoptic בכלי של גוגל ‏(Place ID Finder).",
        showGoogle: "להציג ביקורות מגוגל באתר",
        typed: "ביקורת כתובה",
        googlePhoto: "צילום מגוגל",
        googlePhotoHint: "העלו צילום מסך של ביקורת מגוגל. הוא יוצג כפי שהוא, בלי טקסט.",
        visible: "מוצג באתר",
        pending: "ממתין לאישור",
        ratingTitle: "דירוג גוגל (כרטיס המפה)",
        ratingHint: "הדירוג ומספר הביקורות שמוצגים ליד המפה. השאירו 0 כדי להסתיר.",
        ratingValue: "דירוג ממוצע (למשל 4.9)",
        ratingCount: "מספר ביקורות",
      },
      status: { pending: "ממתין", approved: "אושר", declined: "נדחה", allStatuses: "כל הסטטוסים", allServices: "כל השירותים" },
      gallery: { add: "הוספת תמונה", empty: "אין תמונות עדיין. הוסיפו תמונות לקרוסלה.", caption: "כיתוב (לא חובה)" },
      fields: {
        headline: "כותרת ראשית",
        subtitle: "כותרת משנה",
        body: "תוכן",
        sectionHeading: "כותרת המקטע",
        sectionDescription: "תיאור המקטע",
        teamMembers: "חברי הצוות",
        addMember: "הוספת איש צוות",
        removeMember: "הסרה",
        memberName: "שם",
        memberTitle: "תפקיד",
        memberSpecialty: "התמחות",
        phone: "טלפון",
        email: "אימייל",
        address: "כתובת",
        hours: "שעות פעילות",
        hoursAuto: "שעות הפעילות בפוטר מתעדכנות אוטומטית מתוך ניהול ← יומן ושעות.",
        socialLinks: "רשתות חברתיות",
        addLink: "הוספת קישור",
        linkLabel: "שם הקישור",
        previewLanguage: "שפת תצוגה",
        visibleOnSite: "מוצג באתר",
      },
      svc: {
        order: "סדר",
        nameCol: "שם",
        visible: "מוצג באתר",
        none: "אין סוגי תורים עדיין.",
        addTitle: "הוספת סוג תור",
        editTitle: "עריכת סוג תור",
        name: "שם",
        description: "תיאור (לא חובה)",
        show: "הצגת השירות בטופס קביעת התור",
        deleteTitle: "מחיקת סוג תור",
        deleteWarn: "למחוק? לקוחות חדשים לא יוכלו לבחור בו. תורים קיימים יישארו.",
        gallery: "תמונות נוספות",
        galleryHint: "מוצגות כקרוסלה במסך המלא של השירות",
        addPhoto: "הוספת תמונה",
        detailBg: "רקע מסך מלא",
        detailBgHint: "מוצג במסך מלא בלחיצה על הכרטיס",
        cover: "התמונה הראשית",
        coverHint: "מוצגת על הכרטיס בעמוד",
        setCover: "קבע כראשית",
      },
      overview: { total: "סך התורים", thisMonth: "החודש", latest: "בקשות אחרונות", viewAll: "הצגת הכל", none: "אין תורים עדיין." },
      queue: {
        booked: "נקבע ב",
        customer: "לקוח",
        phone: "טלפון",
        service: "שירות",
        appointment: "מועד התור",
        status: "סטטוס",
        actions: "פעולות",
        none: "אין תורים תואמים.",
        details: "פרטי התור",
        name: "שם",
        email: "אימייל",
        reminderBy: "תזכורת ב",
        notes: "הערות",
        notified: "נשלחה הודעה",
        duration: "משך",
        viewList: "רשימה",
        viewGrid: "יומן",
        more: "עוד",
        dayNone: "אין תורים ביום זה.",
        setTime: "עדכון מועד",
        setTimeDesc: "עדכון ידני של מועד התור — הלקוח יקבל הודעה עם המועד החדש.",
        dateTime: "תאריך ושעה",
        dateTimeHint: "הלקוח כבר בחר מועד באתר; שנו כאן רק אם צריך להזיז את התור.",
      },
    },
  },
  en: {
    dir: "ltr",
    langName: "English",
    nav: { home: "Who We Are", products: "Our Products", gallery: "Gallery", team: "Optometrists", services: "Our Services", reviews: "Reviews", essays: "Articles", book: "Book", contact: "Contact" },
    hero: { badge: "Welcome to MEDOPTIC", cta: "Book Appointment Now", secondary: "See gallery" },
    gallery: { eyebrow: "A look inside", heading: "Gallery", subheading: "Moments, frames and the atmosphere at our store." },
    services: { eyebrow: "What we offer", heading: "Our Services", subheading: "Choose the service that fits you and book in a few taps.", book: "Book this", readMore: "Read more", readLess: "Show less", empty: "No services available right now." },
    essays: { eyebrow: "Worth reading", heading: "Articles", subheading: "Eye-health tips and information from our team.", readMore: "Read the article", close: "Close" },
    products: {
      eyebrow: "Our collection",
      heading: "Our Products",
      subheading: "A curated range of frames and lenses for every style and age.",
      viewDetails: "View details",
      askInStore: "Ask in store",
      currency: (n) => `₪${n.toLocaleString("en-US")}`,
      empty: "No products to show right now.",
      categories: categories_en,
    },
    team: { eyebrow: "The professional team" },
    reviews: {
      eyebrow: "What our customers say",
      heading: "Reviews",
      subheading: "Real experiences from people who visited MEDOPTIC.",
      empty: "No reviews yet. We'd love to hear about your visit!",
    },
    booking: {
      eyebrow: "We'd love to see you",
      heading: "Book an Appointment",
      subheading: "Leave your details and we'll get back to you to confirm.",
      firstName: "First name",
      lastName: "Last name",
      phone: "Phone",
      email: "Email",
      emailOptional: "Email (optional)",
      service: "Service type",
      servicePlaceholder: "Choose a service",
      notes: "Notes",
      notesOptional: "Notes (optional)",
      reminderLabel: "How should we remind you? (pick one or both)",
      reminderSms: "By SMS",
      reminderEmail: "By email",
      submit: "Confirm & book",
      submitHint: "Pick a day and time — your appointment is booked instantly.",
      privacyNotice: "Your details are used only to book your appointment and send reminders. Providing them is not required by law, but we can't book without them. Read more in our",
      privacyLink: "Privacy Policy",
      submitting: "Booking…",
      successTitle: "Appointment booked!",
      successBody: "We've sent you a confirmation, and we'll remind you the day before.",
      bookAnother: "Book another",
      cancel: "Cancel appointment",
      cancelledTitle: "Appointment cancelled",
      cancelQ: "Cancel this appointment?",
      cancelYes: "Yes, cancel it",
      cancelBack: "Back to the site",
      change: "Change date",
      changeTitle: "Pick a new time",
      changeCurrent: "Current time",
      changeConfirm: "Confirm new time",
      changedTitle: "Your appointment was moved!",
      changeLimit: "This booking can't be changed online again. Please call us to change it.",
      continueToTime: "Continue to pick a day & time",
      stepTime: "Pick a day & time",
      back: "Back to details",
      chooseDay: "Which day suits you?",
      chooseHour: "What time?",
      loadingSlots: "Loading available times…",
      noSlotsDay: "No free times on this day",
      noSlotsAtAll: "No free appointments right now. Give us a call and we'll help.",
      slotTaken: "That time was just taken — please pick another.",
      tooMany: "This phone number already has several active bookings. Please call us to arrange more.",
      formExpired: "This page has been open a long time. Please refresh it and try again.",
      yourSlot: "Your appointment",
      dayNote: "Note for this day",
      extraHours: "Extra opening hours",
      durationLabel: "Duration",
      minutesShort: "min",
      closed: "Closed",
      full: "Full",
      services: services_en,
      errors: {
        required: "Required field",
        phone: "Invalid phone number",
        email: "Invalid email address",
        generic: "Something went wrong. Please try again.",
      },
    },
    footer: {
      contact: "Contact",
      hours: "Opening hours",
      address: "Address",
      follow: "Follow us",
      rights: "All rights reserved.",
      adminLink: "Admin",
      directions: "Navigate with Waze",
      privacy: "Privacy Policy",
      cookies: "Cookie Policy",
      terms: "Terms of Use",
      accessibility: "Accessibility Statement",
      credit: "Developed by",
    },
    location: {
      reviewsCount: (n) => `${n.toLocaleString("en-US")} reviews`,
      seeOnGoogle: "See all reviews on Google",
      address: "Address",
      hours: "Opening hours",
      phone: "Phone",
      waze: "Waze",
      maps: "Google Maps",
      book: "Book appointment",
      mapTitle: "Map to MEDOPTIC",
    },
    a11y: {
      open: "Open accessibility menu", title: "Accessibility", close: "Close",
      fontSize: "Text size", decrease: "Decrease text size", increase: "Increase text size",
      contrast: "High contrast", grayscale: "Grayscale", underline: "Underline links", reduceMotion: "Stop animations", reset: "Reset settings",
      statement: "Accessibility Statement",
    },
    carousel: { pause: "Pause scrolling", play: "Resume scrolling", paused: "Paused · press to resume" },
    weekdaysShort: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    weekdaysLong: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    datePicker: {
      pickDate: "Pick a date",
      pickTime: "Pick a time",
      pickDateTime: "Pick date & time",
      today: "Today",
      clear: "Clear",
      done: "Done",
      time: "Time",
    },
    admin: {
      loading: "Loading…",
      viewSite: "View site",
      signOut: "Sign out",
      save: "Save changes",
      saving: "Saving…",
      refresh: "Refresh",
      actions: { approve: "Approve", decline: "Decline", add: "Add", edit: "Edit", delete: "Delete", cancel: "Cancel", search: "Search" },
      bulk: { selected: "selected", deleteSelected: "Delete selected", confirm: "Delete the selected items? This cannot be undone.", deleted: "items deleted" },
      nav: { overview: "Overview", appointments: "Appointments", schedule: "Schedule", vacation: "Vacation", activity: "Activity log", accessLog: "Patient access log", users: "Admin users", tests: "Prescriptions", queueTypes: "Queue Types", products: "Products", content: "Content", sections: "Sections", settings: "Settings" },
      tests: {
        title: "Patient folders & prescriptions",
        subtitle: "Each patient has a folder with all their tests. Search by name or ID.",
        newFolder: "New folder",
        folder: "Folder",
        date: "Date",
        firstName: "First name",
        lastName: "Last name",
        idNumber: "ID number",
        birthDate: "Birth date",
        notes: "Notes",
        none: "No folders yet. Create one or import from a file.",
        saved: "Saved",
        print: "Print / PDF",
        deleteWarn: "Delete this folder and all its tests? This cannot be undone.",
        required: "First name, last name and ID number are required.",
        back: "Back to list",
        searchHint: "Search by name or ID…",
        examsCol: "Tests",
        examsTitle: "Tests",
        addTest: "New test",
        testWord: "Test",
        testName: "Test name (optional)",
        testDate: "Test date",
        results: "Results",
        addResult: "Add result",
        resultLabel: "Label (optional)",
        noExams: "No tests in this folder. Add one.",
        saveFolder: "Save folder",
        deleteTestWarn: "Delete this test?",
        printSelected: "Print selected",
        printAll: "Print all tests",
        saveFirst: "Save the folder to print.",
        import: "Import from file",
        importHint: "PowerPoint (pptx), Excel (xlsx), CSV or Access (accdb) — the system detects the data, groups by ID number and shows it for approval.",
        importing: "Reading the file…",
        importFound: "folders detected in the file. Review the list, untick wrong ones, then confirm:",
        importAll: "Import selected",
        importDone: "folders imported successfully",
        importFail: "Couldn't read the file. Make sure it's pptx / xlsx / csv / accdb.",
        importNone: "No test data detected in the file.",
      },
      schedule: {
        title: "Schedule & opening hours",
        subtitle: "Define when appointments can be booked — customers only see free slots.",
        openingTitle: "Opening hours",
        openingHint: "Pick days and an hour range. Add several rows (e.g. Friday separately).",
        addRule: "Add row",
        daysLabel: "Days",
        start: "From",
        end: "Until",
        windowLabel: "How many days ahead can be booked",
        windowHint: "Customers can only pick a slot within this range.",
        durationsTitle: "Appointment duration per service",
        durationsHint: "How many minutes each appointment takes — the system reserves this time automatically.",
        minutes: "minutes",
        footerNote: "Opening hours update automatically in the site footer.",
        noRules: "No opening hours defined — add a row so customers can book.",
        invalidRule: "Each row needs at least one day and a start time before the end time.",
        noteLabel: "Note for customers (optional)",
        noteHint: "Shown next to these days everywhere the opening hours appear, and in the booking calendar. Writing it in Hebrew is enough — it shows in every language until you translate it. E.g. “Lunch break 13:00–14:00”.",
        saved: "Schedule saved",
        extraTitle: "Extra hours on a specific date",
        extraHint: "Open bookings on a chosen day beyond the opening hours, like the eve of a holiday or one Saturday. The day still follows its regular opening hours; these hours are added on top.",
        addExtra: "Add date",
        dateLabel: "Date",
        noExtra: "No extra hours. Every day follows the opening hours.",
        regularHours: "Regular hours that day: {hours}",
        regularClosed: "Normally closed that day, so these will be its only hours.",
        inVacation: "This date is inside a vacation, so it stays closed until you remove the vacation.",
        fromDate: "Customers will see this date from {date}, when it enters the booking window.",
        insideRegular: "These hours are already inside the regular opening hours.",
        invalidExtra: "Each extra date needs a date from today on and a start time before the end time.",
        extraNoteHint: "Shown on that date in the booking calendar and under the opening hours.",
      },
      vacation: {
        title: "Vacation & closures",
        subtitle: "Pick date ranges when bookings are closed — those days turn off automatically for customers.",
        addRange: "Add range",
        start: "From",
        end: "Until",
        note: "Note (internal only)",
        notePlaceholder: "e.g. Summer closure",
        noRanges: "No closure ranges set.",
        invalidRange: "Each range needs a start and end date, with start no later than end.",
        saved: "Vacation saved",
      },
      activity: {
        title: "Activity log",
        subtitle: "Everything that happened to appointments — who booked, who cancelled, when, and every detail.",
        empty: "No activity recorded yet.",
        loadError: "Failed to load the log.",
        refresh: "Refresh",
        type: { booked: "Booked", cancelled: "Cancelled", rescheduled: "Rescheduled", approved: "Approved", declined: "Declined" },
        by: { customer: "Customer", admin: "Staff" },
        service: "Service",
        phone: "Phone",
        email: "Email",
        time: "Time",
        previousTime: "Previous time",
        reason: "Reason",
      },
      accessLog: {
        title: "Patient access log",
        subtitle: "Every read, save, delete, import and backup of patient folders. Time, action and folder id are recorded, never contents.",
        empty: "No entries in this period.",
        loadError: "Failed to load the log.",
        refresh: "Refresh",
        period: "Period",
        days: "days",
        time: "Time",
        action: "Action",
        folder: "Folder",
        count: "Count",
        ip: "IP address",
        allFolders: "folders",
        admin: "Admin",
        actions: { read: "Viewed", write: "Saved", delete: "Deleted", import: "Imported", backup: "Backed up" },
      },
      signedInAs: "Signed in as",
      users: {
        title: "Admin users",
        subtitle: "Everyone on the team gets their own login, so the patient access log shows who did what. Only the owner can add or remove users.",
        ownerNote: "The owner is the existing admin-password login (no email). Changing a password ends only that user's sessions.",
        empty: "No other admin users yet.",
        loadError: "Could not load the users.",
        name: "Name",
        email: "Email",
        password: "Starting password (at least 10 characters)",
        passwordHint: "Give the password to the person separately. They can change it in Settings.",
        add: "Add user",
        adding: "Adding…",
        added: "User added",
        remove: "Remove",
        removeConfirm: "Remove this user? They are signed out immediately.",
        removed: "User removed",
        addedBy: "Added by",
        errors: { invalid_name: "Enter a name.", invalid_email: "That email address is not valid.", too_short: "The password is too short (at least 10 characters).", too_common: "That password is too easy to guess (a common password, a sequence or a word like medoptic). Choose another.", exists: "A user with this email already exists.", too_many: "The maximum number of users is reached." },
      },
      settings: {
        title: "Settings",
        subtitle: "Change the admin password.",
        current: "Current password",
        newPass: "New password",
        confirm: "Confirm password",
        save: "Update password",
        saved: "Password updated",
        mismatch: "Passwords don't match",
        tooShort: "Password too short (at least 10 characters)",
        tooCommon: "That password is too easy to guess (a common password, a sequence or a word like medoptic). Choose another.",
        wrongCurrent: "Current password is incorrect",
      },
      photos: {
        title: "Photos on this computer",
        intro: "Photos are kept in a folder on the clinic computer only, never on the server. Phones send them encrypted, and this computer opens and saves them.",
        unsupported: "Use Chrome or Edge on the clinic computer",
        useThis: "Use this computer for photos",
        oneDriveHelp: "Choose a folder inside OneDrive so the photos are backed up automatically.",
        hereOn: "This computer keeps the photos",
        folder: "Folder",
        allowAccess: "Allow access to the photos folder",
        notSetUp: "No computer is set up for photos yet.",
        elsewhere: (label) => `The photos are kept on another computer: ${label}`,
        repairWarn: "Photos still waiting for the old computer will be lost. Continue?",
        pairedToast: "This computer now keeps the photos",
        pairFail: "Could not set up this computer",
        ownerOnly: "Only the owner can set up the photo computer.",
        section: "Photos",
        add: "Add photo",
        addMany: "Add photos",
        drop: "or drop photos here",
        sending: "Sending…",
        sent: "Sent to the clinic computer ✓ (it appears there when the computer is on)",
        needPair: "The owner must first set up the clinic computer (Settings → Photos on this computer).",
        onClinic: (n) => `${n} ${n === 1 ? "photo" : "photos"} on the clinic computer`,
        waiting: (n) => `${n} waiting to be saved`,
        none: "No photos yet.",
        remove: "Delete",
        removeConfirm: "Delete this photo? The file will be removed from this computer.",
        close: "Close",
        saving: "Saving…",
        savedN: (n) => `${n} ${n === 1 ? "photo" : "photos"} saved to this computer`,
        notImage: "This file is not a picture",
        sendFail: "Could not send the photo",
        tooBig: "The photo is too large",
        missingFile: "The photo file was not found on this computer",
        accessBanner: "To save photos, allow access to the photos folder.",
        reload: "Reload",
      },
      twoFactor: {
        title: "Two-step sign-in",
        intro: "A second step at sign-in: a code from an authenticator app on your phone. It is on for your account only; until you turn it on, sign-in stays as it is.",
        unavailable: "Two-step sign-in is not available right now (a server secret is missing).",
        start: "Turn on",
        addKey: "Add the key to your authenticator app (or open the link on your phone), then type the 6-digit code it shows.",
        keyLabel: "Key",
        openApp: "Open in app",
        codeLabel: "Code",
        confirm: "Confirm and turn on",
        backupTitle: "Backup codes",
        backupNote: "Keep them somewhere safe. Each code works once and is never shown again.",
        on: "Two-step sign-in is on.",
        backupLeft: "Backup codes left:",
        disable: "Turn off",
        disableNote: "To turn it off, enter your password and a current code (or a backup code).",
        passwordLabel: "Password",
        wrong: "The password or code is wrong.",
        locked: "Too many attempts. Try again later.",
        enabledToast: "Two-step sign-in is on",
        disabledToast: "Two-step sign-in is off",
        resetUser: "Reset two-step",
        resetConfirm: "Reset this user's two-step sign-in? They will be signed out.",
        resetDone: "Two-step sign-in reset",
        loginCode: "Verification code",
        loginCodeHint: "The 6-digit code from your app, or a backup code.",
        error: "Something went wrong. Try again.",
      },
      login: {
        title: "Admin sign in",
        subtitle: "Enter the admin password to continue.",
        emailLabel: "Email (admin users only)",
        emailHint: "Leave empty to sign in with the owner password.",
        passwordLabel: "Password",
        signIn: "Sign in",
        signingIn: "Signing in…",
        wrong: "Incorrect password. Try again.",
        locked: "Too many attempts. Try again later.",
        error: "Something went wrong. Try again.",
        demo: "Demo password:",
        showPassword: "Show password",
        hidePassword: "Hide password",
      },
      titles: {
        overview: "Dashboard",
        overviewSub: "Overview of appointments and catalogue.",
        appointments: "Appointments",
        appointmentsSub: "Review, approve or decline booking requests.",
        queueTypes: "Queue Types",
        queueTypesSub: "The services customers can book. They appear in the booking form and the filters.",
        products: "Products",
        productsSub: "Items here appear in the website's product grid.",
        content: "Content",
        contentSub: "Edit text, fonts and images. The preview updates as you type; changes go live on save.",
      },
      contentTabs: { hero: "Who We Are", gallery: "Gallery", team: "Optometrists", services: "Services", reviews: "Reviews", essays: "Essays", blocks: "Blocks", footer: "Footer", backgrounds: "Backgrounds", layout: "Layout" },
      essay: { subtitle: "Articles show as cards, like the services; tapping one opens the whole article.", titleField: "Title", bodyField: "Text", add: "Add article", remove: "Remove", none: "No articles yet.", galleryHint: "shown as a carousel in the full-screen article" },
      bg: { subtitle: "Upload a background image for any section. It appears softly behind the content." },
      preview: { label: "Live preview — updates when you Save" },
      toasts: { saved: "Saved — live on the site", saveError: "Could not save" },
      imageUpload: { upload: "Upload image", replace: "Replace image", remove: "Remove", uploading: "Uploading…", failed: "Upload failed" },
      positioner: { label: "Reposition photo", hint: "drag the image to frame it", reset: "Reset", frameShape: "Frame shape:", align: "Align:" },
      sections: {
        subtitle: "Show/hide sections and reorder them. This controls both the page and the nav tabs.",
        tip: "Tip: hiding Booking or Contact removes the booking form / contact details from the site — usually keep those on.",
        shown: "Shown",
        hidden: "Hidden",
        showHint: "Hidden — tap to show",
        hideHint: "Shown — tap to hide",
        moveUp: "Move up",
        moveDown: "Move down",
      },
      prod: {
        colImage: "Image",
        colName: "Name",
        colCategory: "Category",
        colPrice: "Price",
        colActions: "Actions",
        none: "No products yet.",
        addTitle: "Add product",
        editTitle: "Edit product",
        nameLabel: "Name",
        descLabel: "Description",
        priceLabel: "Price (₪)",
        priceHint: "0 = \"ask in store\"",
        categoryLabel: "Category",
        saveProduct: "Save product",
        deleteTitle: "Delete product",
        deleteConfirmPre: "Delete ",
        deleteConfirmPost: "? This cannot be undone.",
        nameRequired: "Please enter a product name",
        updated: "Product updated",
        added: "Product added",
        saveError: "Could not save product",
        deleted: "Product deleted",
        deleteError: "Could not delete product",
      },
      reviews: {
        subtitle: "Add customer reviews by hand, or connect Google to pull them in automatically.",
        author: "Customer name",
        rating: "Rating (stars)",
        text: "Review text",
        date: "Date",
        datePlaceholder: "e.g. May 2026",
        add: "Add review",
        remove: "Remove",
        none: "No manual reviews yet.",
        googleTitle: "Google reviews (automatic)",
        googleHelp: "To pull reviews from Google you need an API key (the GOOGLE_PLACES_API_KEY env var) and a Place ID.",
        placeId: "Google Place ID",
        placeIdHint: "Find the Place ID for ‘מדאופטיק Medoptic’ using Google's Place ID Finder tool.",
        showGoogle: "Show Google reviews on the site",
        typed: "Typed review",
        googlePhoto: "Google photo",
        googlePhotoHint: "Upload a screenshot of a Google review. It's shown as-is, with no text.",
        visible: "Shown on site",
        pending: "Pending approval",
        ratingTitle: "Google rating (map card)",
        ratingHint: "The rating and review count shown next to the map. Leave 0 to hide it.",
        ratingValue: "Average rating (e.g. 4.9)",
        ratingCount: "Number of reviews",
      },
      status: { pending: "Pending", approved: "Approved", declined: "Declined", allStatuses: "All statuses", allServices: "All services" },
      gallery: { add: "Add image", empty: "No images yet. Add images to the carousel.", caption: "Caption (optional)" },
      fields: {
        headline: "Headline",
        subtitle: "Subtitle",
        body: "Body",
        sectionHeading: "Section heading",
        sectionDescription: "Section description",
        teamMembers: "Team members",
        addMember: "Add member",
        removeMember: "Remove",
        memberName: "Name",
        memberTitle: "Title",
        memberSpecialty: "Specialty",
        phone: "Phone",
        email: "Email",
        address: "Address",
        hours: "Opening hours",
        hoursAuto: "Footer opening hours update automatically from Admin → Schedule.",
        socialLinks: "Social links",
        addLink: "Add link",
        linkLabel: "Link label",
        previewLanguage: "Preview language",
        visibleOnSite: "Visible on site",
      },
      svc: {
        order: "Order",
        nameCol: "Name",
        visible: "Visible on site",
        none: "No queue types yet.",
        addTitle: "Add queue type",
        editTitle: "Edit queue type",
        name: "Name",
        description: "Description (optional)",
        show: "Show this service on the booking form",
        deleteTitle: "Delete queue type",
        deleteWarn: "Delete it? New bookings can't choose it. Existing appointments stay.",
        gallery: "More photos",
        galleryHint: "shown as a carousel in the full-screen detail view",
        addPhoto: "Add photo",
        detailBg: "Detail background",
        detailBgHint: "shown full-screen when the card is tapped",
        cover: "Cover photo",
        coverHint: "the face shown on the card",
        setCover: "Make cover",
      },
      overview: { total: "Total appointments", thisMonth: "This month", latest: "Latest requests", viewAll: "View all", none: "No appointments yet." },
      queue: {
        booked: "Booked",
        customer: "Customer",
        phone: "Phone",
        service: "Service",
        appointment: "Appointment",
        status: "Status",
        actions: "Actions",
        none: "No appointments match.",
        details: "Appointment details",
        name: "Name",
        email: "Email",
        reminderBy: "Reminder by",
        notes: "Notes",
        notified: "Notified",
        duration: "Duration",
        viewList: "List",
        viewGrid: "Calendar",
        more: "more",
        dayNone: "No appointments on this day.",
        setTime: "Reschedule",
        setTimeDesc: "Manually change the appointment time — the customer is notified with the new time.",
        dateTime: "Date & time",
        dateTimeHint: "The customer already picked a time on the site; change it here only to move the appointment.",
      },
    },
  },
  ru: {
    dir: "ltr",
    langName: "Русский",
    nav: { home: "О нас", products: "Продукция", gallery: "Галерея", team: "Оптометристы", services: "Услуги", reviews: "Отзывы", essays: "Статьи", book: "Запись", contact: "Контакты" },
    hero: { badge: "Добро пожаловать в MEDOPTIC", cta: "Записаться сейчас", secondary: "Смотреть галерею" },
    gallery: { eyebrow: "Загляните к нам", heading: "Галерея", subheading: "Моменты, оправы и атмосфера нашего магазина." },
    services: { eyebrow: "Что мы предлагаем", heading: "Наши услуги", subheading: "Выберите подходящую услугу и запишитесь за пару касаний.", book: "Записаться", readMore: "Подробнее", readLess: "Свернуть", empty: "Сейчас нет доступных услуг." },
    essays: { eyebrow: "Полезно знать", heading: "Статьи", subheading: "Советы и информация о здоровье глаз от нашей команды.", readMore: "Читать статью", close: "Закрыть" },
    products: {
      eyebrow: "Наша коллекция",
      heading: "Наша продукция",
      subheading: "Подобранный ассортимент оправ и линз для любого стиля и возраста.",
      viewDetails: "Подробнее",
      askInStore: "Уточнить в магазине",
      currency: (n) => `₪${n.toLocaleString("ru-RU")}`,
      empty: "Сейчас нет товаров для показа.",
      categories: categories_ru,
    },
    team: { eyebrow: "Профессиональная команда" },
    reviews: {
      eyebrow: "Что говорят клиенты",
      heading: "Отзывы",
      subheading: "Реальные впечатления тех, кто побывал в MEDOPTIC.",
      empty: "Пока нет отзывов. Будем рады услышать о вашем визите!",
    },
    booking: {
      eyebrow: "Будем рады вас видеть",
      heading: "Запись на приём",
      subheading: "Оставьте данные, и мы свяжемся с вами для подтверждения.",
      firstName: "Имя",
      lastName: "Фамилия",
      phone: "Телефон",
      email: "Эл. почта",
      emailOptional: "Эл. почта (необязательно)",
      service: "Тип услуги",
      servicePlaceholder: "Выберите услугу",
      notes: "Примечания",
      notesOptional: "Примечания (необязательно)",
      reminderLabel: "Как напомнить вам? (можно выбрать оба)",
      reminderSms: "По SMS",
      reminderEmail: "По эл. почте",
      submit: "Подтвердить запись",
      submitHint: "Выберите день и время — запись подтверждается сразу.",
      privacyNotice: "Ваши данные используются только для записи на приём и напоминаний. Закон не обязывает их предоставлять, но без них мы не сможем вас записать. Подробнее —",
      privacyLink: "политика конфиденциальности",
      submitting: "Записываем…",
      successTitle: "Вы записаны!",
      successBody: "Мы отправили подтверждение и напомним за день до приёма.",
      bookAnother: "Записаться ещё раз",
      cancel: "Отменить запись",
      cancelledTitle: "Запись отменена",
      cancelQ: "Отменить эту запись?",
      cancelYes: "Да, отменить",
      cancelBack: "Вернуться на сайт",
      change: "Перенести запись",
      changeTitle: "Выберите новое время",
      changeCurrent: "Текущее время",
      changeConfirm: "Подтвердить новое время",
      changedTitle: "Запись перенесена!",
      changeLimit: "Эту запись больше нельзя перенести онлайн. Позвоните нам, чтобы изменить её.",
      continueToTime: "Далее: выбрать день и время",
      stepTime: "Выбор дня и времени",
      back: "Назад к данным",
      chooseDay: "Какой день вам удобен?",
      chooseHour: "Во сколько?",
      loadingSlots: "Загружаем свободное время…",
      noSlotsDay: "В этот день нет свободного времени",
      noSlotsAtAll: "Сейчас нет свободных мест. Позвоните нам — мы поможем.",
      slotTaken: "Это время только что заняли — выберите другое.",
      tooMany: "На этот номер телефона уже есть несколько активных записей. Позвоните нам, чтобы записаться ещё.",
      formExpired: "Страница была открыта слишком долго. Обновите её и попробуйте снова.",
      yourSlot: "Ваша запись",
      dayNote: "Примечание к этому дню",
      extraHours: "Дополнительные часы работы",
      durationLabel: "Длительность",
      minutesShort: "мин",
      closed: "Закрыто",
      full: "Занято",
      services: services_ru,
      errors: {
        required: "Обязательное поле",
        phone: "Неверный номер телефона",
        email: "Неверный адрес эл. почты",
        generic: "Что-то пошло не так. Попробуйте снова.",
      },
    },
    footer: {
      contact: "Контакты",
      hours: "Часы работы",
      address: "Адрес",
      follow: "Мы в соцсетях",
      rights: "Все права защищены.",
      adminLink: "Админ",
      directions: "Проложить маршрут в Waze",
      privacy: "Политика конфиденциальности",
      cookies: "Политика cookie",
      terms: "Условия использования",
      accessibility: "Заявление о доступности",
      credit: "Разработчик —",
    },
    location: {
      reviewsCount: (n) => `Отзывов: ${n.toLocaleString("ru-RU")}`,
      seeOnGoogle: "Все отзывы в Google",
      address: "Адрес",
      hours: "Часы работы",
      phone: "Телефон",
      waze: "Waze",
      maps: "Google Maps",
      book: "Записаться",
      mapTitle: "Карта проезда в MEDOPTIC",
    },
    a11y: {
      open: "Открыть меню доступности", title: "Доступность", close: "Закрыть",
      fontSize: "Размер текста", decrease: "Уменьшить текст", increase: "Увеличить текст",
      contrast: "Высокий контраст", grayscale: "Оттенки серого", underline: "Подчеркнуть ссылки", reduceMotion: "Остановить анимацию", reset: "Сбросить настройки",
      statement: "Заявление о доступности",
    },
    carousel: { pause: "Остановить прокрутку", play: "Продолжить прокрутку", paused: "Пауза · нажмите, чтобы продолжить" },
    weekdaysShort: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"],
    weekdaysLong: ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"],
    datePicker: {
      pickDate: "Выбрать дату",
      pickTime: "Выбрать время",
      pickDateTime: "Дата и время",
      today: "Сегодня",
      clear: "Очистить",
      done: "Готово",
      time: "Время",
    },
    admin: {
      loading: "Загрузка…",
      viewSite: "Открыть сайт",
      signOut: "Выйти",
      save: "Сохранить",
      saving: "Сохранение…",
      refresh: "Обновить",
      actions: { approve: "Подтвердить", decline: "Отклонить", add: "Добавить", edit: "Изменить", delete: "Удалить", cancel: "Отмена", search: "Поиск" },
      bulk: { selected: "выбрано", deleteSelected: "Удалить выбранные", confirm: "Удалить выбранные элементы? Действие необратимо.", deleted: "элементов удалено" },
      nav: { overview: "Обзор", appointments: "Записи", schedule: "Расписание", vacation: "Отпуск", activity: "Журнал активности", accessLog: "Журнал доступа к пациентам", users: "Администраторы", tests: "Рецепты", queueTypes: "Типы услуг", products: "Товары", content: "Контент", sections: "Разделы", settings: "Настройки" },
      tests: {
        title: "Карточки пациентов и рецепты",
        subtitle: "У каждого пациента папка со всеми проверками. Поиск по имени или ID.",
        newFolder: "Новая папка",
        folder: "Папка",
        date: "Дата",
        firstName: "Имя",
        lastName: "Фамилия",
        idNumber: "Номер ID",
        birthDate: "Дата рождения",
        notes: "Примечания",
        none: "Пока нет папок. Создайте или импортируйте из файла.",
        saved: "Сохранено",
        print: "Печать / PDF",
        deleteWarn: "Удалить папку и все её проверки? Действие необратимо.",
        required: "Обязательны имя, фамилия и номер ID.",
        back: "К списку",
        searchHint: "Поиск по имени или номеру ID…",
        examsCol: "Проверки",
        examsTitle: "Проверки",
        addTest: "Новая проверка",
        testWord: "Проверка",
        testName: "Название проверки (необязательно)",
        testDate: "Дата проверки",
        results: "Результаты",
        addResult: "Добавить результат",
        resultLabel: "Заголовок (необязательно)",
        noExams: "В папке нет проверок. Добавьте.",
        saveFolder: "Сохранить папку",
        deleteTestWarn: "Удалить эту проверку?",
        printSelected: "Печать выбранных",
        printAll: "Печать всех проверок",
        saveFirst: "Сохраните папку для печати.",
        import: "Импорт из файла",
        importHint: "PowerPoint (pptx), Excel (xlsx), CSV или Access (accdb) — система распознаёт данные, группирует по номеру ID и показывает для подтверждения.",
        importing: "Читаем файл…",
        importFound: "папок найдено в файле. Проверьте список, снимите неверные и подтвердите:",
        importAll: "Импортировать выбранные",
        importDone: "папок импортировано",
        importFail: "Не удалось прочитать файл. Убедитесь, что это pptx / xlsx / csv / accdb.",
        importNone: "Данные проверок в файле не найдены.",
      },
      schedule: {
        title: "Расписание и часы работы",
        subtitle: "Определите, когда можно записаться — клиенты видят только свободные слоты.",
        openingTitle: "Часы работы",
        openingHint: "Выберите дни и диапазон часов. Можно добавить несколько строк (например, пятницу отдельно).",
        addRule: "Добавить строку",
        daysLabel: "Дни",
        start: "С",
        end: "До",
        windowLabel: "На сколько дней вперёд можно записаться",
        windowHint: "Клиенты смогут выбрать время только в этом диапазоне.",
        durationsTitle: "Длительность приёма по услугам",
        durationsHint: "Сколько минут занимает приём — система автоматически резервирует это время.",
        minutes: "минут",
        footerNote: "Часы работы автоматически обновляются в подвале сайта.",
        noRules: "Часы работы не заданы — добавьте строку, чтобы клиенты могли записаться.",
        invalidRule: "В каждой строке выберите хотя бы один день; время начала должно быть раньше конца.",
        noteLabel: "Примечание для клиентов (необязательно)",
        noteHint: "Показывается рядом с этими днями везде, где указаны часы работы, и в календаре записи. Достаточно написать на иврите — примечание будет видно на всех языках, пока вы его не переведёте. Например: «Обеденный перерыв 13:00–14:00».",
        saved: "Расписание сохранено",
        extraTitle: "Дополнительные часы в определённый день",
        extraHint: "Откройте запись в выбранный день сверх часов работы, например накануне праздника или в одну из суббот. День по-прежнему следует обычным часам работы, а эти часы добавляются к ним.",
        addExtra: "Добавить дату",
        dateLabel: "Дата",
        noExtra: "Дополнительных часов нет. Все дни идут по часам работы.",
        regularHours: "Обычные часы в этот день: {hours}",
        regularClosed: "Обычно в этот день закрыто, поэтому это будут единственные часы.",
        inVacation: "Дата попадает в отпуск, поэтому день останется закрытым, пока вы не уберёте отпуск.",
        fromDate: "Клиенты увидят эту дату с {date}, когда она войдёт в окно записи.",
        insideRegular: "Эти часы уже входят в обычные часы работы.",
        invalidExtra: "Для каждой дополнительной даты выберите дату не раньше сегодняшней и время начала раньше конца.",
        extraNoteHint: "Показывается в этот день в календаре записи и под часами работы.",
      },
      vacation: {
        title: "Отпуск и закрытия",
        subtitle: "Выберите диапазоны дат, когда запись закрыта — эти дни автоматически станут недоступны для клиентов.",
        addRange: "Добавить диапазон",
        start: "С",
        end: "По",
        note: "Заметка (только для внутреннего использования)",
        notePlaceholder: "например: летний отпуск",
        noRanges: "Диапазоны закрытия не заданы.",
        invalidRange: "В каждом диапазоне укажите дату начала и окончания; начало не позже окончания.",
        saved: "Отпуск сохранён",
      },
      activity: {
        title: "Журнал активности",
        subtitle: "Всё, что происходило с записями — кто записался, кто отменил, когда и все детали.",
        empty: "Активность пока не зафиксирована.",
        loadError: "Не удалось загрузить журнал.",
        refresh: "Обновить",
        type: { booked: "Запись создана", cancelled: "Запись отменена", rescheduled: "Запись перенесена", approved: "Запись подтверждена", declined: "Запись отклонена" },
        by: { customer: "Клиент", admin: "Сотрудник" },
        service: "Услуга",
        phone: "Телефон",
        email: "Эл. почта",
        time: "Время",
        previousTime: "Предыдущее время",
        reason: "Причина",
      },
      accessLog: {
        title: "Журнал доступа к пациентам",
        subtitle: "Каждое чтение, сохранение, удаление, импорт и резервное копирование карточек пациентов. Записываются время, действие и номер карточки, но не содержимое.",
        empty: "Записей за этот период нет.",
        loadError: "Не удалось загрузить журнал.",
        refresh: "Обновить",
        period: "Период",
        days: "дн.",
        time: "Время",
        action: "Действие",
        folder: "Карточка",
        count: "Количество",
        ip: "IP-адрес",
        allFolders: "карточек",
        admin: "Админ",
        actions: { read: "Просмотр", write: "Сохранение", delete: "Удаление", import: "Импорт", backup: "Копия" },
      },
      signedInAs: "Вы вошли как",
      users: {
        title: "Администраторы",
        subtitle: "У каждого сотрудника свой вход, поэтому в журнале доступа к пациентам видно, кто что сделал. Добавлять и удалять пользователей может только владелец.",
        ownerNote: "Владелец — это существующий вход с паролем администратора (без email). Смена пароля завершает сессии только этого пользователя.",
        empty: "Других администраторов пока нет.",
        loadError: "Не удалось загрузить пользователей.",
        name: "Имя",
        email: "Email",
        password: "Начальный пароль (не менее 10 символов)",
        passwordHint: "Передайте пароль человеку отдельно. Он сможет сменить его в настройках.",
        add: "Добавить пользователя",
        adding: "Добавление…",
        added: "Пользователь добавлен",
        remove: "Удалить",
        removeConfirm: "Удалить пользователя? Он будет немедленно отключён.",
        removed: "Пользователь удалён",
        addedBy: "Добавил(а)",
        errors: { invalid_name: "Введите имя.", invalid_email: "Некорректный адрес email.", too_short: "Пароль слишком короткий (не менее 10 символов).", too_common: "Этот пароль слишком легко угадать (распространённый пароль, последовательность или слово вроде medoptic). Выберите другой.", exists: "Пользователь с таким email уже существует.", too_many: "Достигнуто максимальное число пользователей." },
      },
      settings: {
        title: "Настройки",
        subtitle: "Изменить пароль администратора.",
        current: "Текущий пароль",
        newPass: "Новый пароль",
        confirm: "Подтвердите пароль",
        save: "Обновить пароль",
        saved: "Пароль обновлён",
        mismatch: "Пароли не совпадают",
        tooShort: "Пароль слишком короткий (минимум 10 символов)",
        tooCommon: "Этот пароль слишком легко угадать (распространённый пароль, последовательность или слово вроде medoptic). Выберите другой.",
        wrongCurrent: "Неверный текущий пароль",
      },
      photos: {
        title: "Фото на этом компьютере",
        intro: "Фото хранятся только в папке на компьютере клиники, а не на сервере. Телефоны отправляют их в зашифрованном виде, а этот компьютер открывает и сохраняет их.",
        unsupported: "Используйте Chrome или Edge на компьютере клиники",
        useThis: "Использовать этот компьютер для фото",
        oneDriveHelp: "Выберите папку внутри OneDrive, чтобы фото сохранялись в резервной копии автоматически.",
        hereOn: "Этот компьютер хранит фото",
        folder: "Папка",
        allowAccess: "Разрешить доступ к папке с фото",
        notSetUp: "Компьютер для фото ещё не настроен.",
        elsewhere: (label) => `Фото хранятся на другом компьютере: ${label}`,
        repairWarn: "Фото, которые ещё ждут прежний компьютер, будут потеряны. Продолжить?",
        pairedToast: "Теперь этот компьютер хранит фото",
        pairFail: "Не удалось настроить этот компьютер",
        ownerOnly: "Настроить компьютер для фото может только владелец.",
        section: "Фото",
        add: "Добавить фото",
        addMany: "Добавить фото",
        drop: "или перетащите фото сюда",
        sending: "Отправка…",
        sent: "Отправлено на компьютер клиники ✓ (появится там, когда компьютер включён)",
        needPair: "Сначала владелец должен настроить компьютер клиники (Настройки → Фото на этом компьютере).",
        onClinic: (n) => `Фото на компьютере клиники: ${n}`,
        waiting: (n) => `Ждут сохранения: ${n}`,
        none: "Фото пока нет.",
        remove: "Удалить",
        removeConfirm: "Удалить это фото? Файл будет удалён с этого компьютера.",
        close: "Закрыть",
        saving: "Сохранение…",
        savedN: (n) => `Фото сохранено на этом компьютере: ${n}`,
        notImage: "Этот файл не является изображением",
        sendFail: "Не удалось отправить фото",
        tooBig: "Фото слишком большое",
        missingFile: "Файл фото не найден на этом компьютере",
        accessBanner: "Чтобы сохранять фото, разрешите доступ к папке с фото.",
        reload: "Обновить",
      },
      twoFactor: {
        title: "Двухэтапный вход",
        intro: "Второй шаг при входе: код из приложения-аутентификатора на телефоне. Включается только для вашей учётной записи; пока он выключен, вход остаётся прежним.",
        unavailable: "Двухэтапный вход сейчас недоступен (на сервере не задан секрет).",
        start: "Включить",
        addKey: "Добавьте ключ в приложение-аутентификатор (или откройте ссылку на телефоне) и введите 6-значный код.",
        keyLabel: "Ключ",
        openApp: "Открыть в приложении",
        codeLabel: "Код",
        confirm: "Подтвердить и включить",
        backupTitle: "Резервные коды",
        backupNote: "Храните их в надёжном месте. Каждый код действует один раз и больше не показывается.",
        on: "Двухэтапный вход включён.",
        backupLeft: "Осталось резервных кодов:",
        disable: "Выключить",
        disableNote: "Чтобы выключить, введите пароль и текущий код (или резервный код).",
        passwordLabel: "Пароль",
        wrong: "Неверный пароль или код.",
        locked: "Слишком много попыток. Попробуйте позже.",
        enabledToast: "Двухэтапный вход включён",
        disabledToast: "Двухэтапный вход выключен",
        resetUser: "Сбросить двухэтапный вход",
        resetConfirm: "Сбросить двухэтапный вход этого пользователя? Он будет выведен из системы.",
        resetDone: "Двухэтапный вход сброшен",
        loginCode: "Код подтверждения",
        loginCodeHint: "6-значный код из приложения или резервный код.",
        error: "Что-то пошло не так. Попробуйте снова.",
      },
      login: {
        title: "Вход для админа",
        subtitle: "Введите пароль администратора, чтобы продолжить.",
        emailLabel: "Email (только для администраторов)",
        emailHint: "Оставьте пустым для входа с паролем владельца.",
        passwordLabel: "Пароль",
        signIn: "Войти",
        signingIn: "Вход…",
        wrong: "Неверный пароль. Попробуйте снова.",
        locked: "Слишком много попыток. Попробуйте позже.",
        error: "Что-то пошло не так. Попробуйте снова.",
        demo: "Демо-пароль:",
        showPassword: "Показать пароль",
        hidePassword: "Скрыть пароль",
      },
      titles: {
        overview: "Панель",
        overviewSub: "Обзор записей и каталога.",
        appointments: "Записи",
        appointmentsSub: "Просмотр, подтверждение или отклонение заявок.",
        queueTypes: "Типы услуг",
        queueTypesSub: "Услуги, которые могут выбрать клиенты. Показаны в форме записи и фильтрах.",
        products: "Товары",
        productsSub: "Эти позиции отображаются в каталоге на сайте.",
        content: "Контент",
        contentSub: "Редактирование текста, шрифтов и изображений. Предпросмотр обновляется на лету; изменения публикуются при сохранении.",
      },
      contentTabs: { hero: "О нас", gallery: "Галерея", team: "Оптометристы", services: "Услуги", reviews: "Отзывы", essays: "Статьи", blocks: "Блоки", footer: "Подвал", backgrounds: "Фоны", layout: "Порядок" },
      essay: { subtitle: "Статьи показываются карточками, как услуги; по нажатию открывается вся статья.", titleField: "Заголовок", bodyField: "Текст", add: "Добавить статью", remove: "Удалить", none: "Пока нет статей.", galleryHint: "показываются каруселью в полноэкранной статье" },
      bg: { subtitle: "Загрузите фоновое изображение для раздела. Оно появится мягко за контентом." },
      preview: { label: "Живой предпросмотр — обновляется при сохранении" },
      toasts: { saved: "Сохранено — опубликовано на сайте", saveError: "Не удалось сохранить" },
      imageUpload: { upload: "Загрузить фото", replace: "Заменить фото", remove: "Удалить", uploading: "Загрузка…", failed: "Не удалось загрузить" },
      positioner: { label: "Положение фото", hint: "перетащите изображение, чтобы кадрировать", reset: "Сброс", frameShape: "Форма рамки:", align: "Выравнивание:" },
      sections: {
        subtitle: "Показать/скрыть разделы и изменить их порядок. Это влияет и на страницу, и на вкладки навигации.",
        tip: "Совет: скрытие записи или контактов убирает с сайта форму записи / контактные данные — обычно их лучше оставить включёнными.",
        shown: "Показан",
        hidden: "Скрыт",
        showHint: "Скрыт — нажмите, чтобы показать",
        hideHint: "Показан — нажмите, чтобы скрыть",
        moveUp: "Вверх",
        moveDown: "Вниз",
      },
      prod: {
        colImage: "Фото",
        colName: "Название",
        colCategory: "Категория",
        colPrice: "Цена",
        colActions: "Действия",
        none: "Пока нет товаров.",
        addTitle: "Добавить товар",
        editTitle: "Изменить товар",
        nameLabel: "Название",
        descLabel: "Описание",
        priceLabel: "Цена (₪)",
        priceHint: "0 = «уточнить в магазине»",
        categoryLabel: "Категория",
        saveProduct: "Сохранить товар",
        deleteTitle: "Удалить товар",
        deleteConfirmPre: "Удалить ",
        deleteConfirmPost: "? Это действие нельзя отменить.",
        nameRequired: "Введите название товара",
        updated: "Товар обновлён",
        added: "Товар добавлен",
        saveError: "Не удалось сохранить товар",
        deleted: "Товар удалён",
        deleteError: "Не удалось удалить товар",
      },
      reviews: {
        subtitle: "Добавляйте отзывы клиентов вручную или подключите Google для автоматической загрузки.",
        author: "Имя клиента",
        rating: "Оценка (звёзды)",
        text: "Текст отзыва",
        date: "Дата",
        datePlaceholder: "напр.: май 2026",
        add: "Добавить отзыв",
        remove: "Удалить",
        none: "Пока нет отзывов, добавленных вручную.",
        googleTitle: "Отзывы Google (автоматически)",
        googleHelp: "Чтобы загружать отзывы из Google, нужен API-ключ (переменная GOOGLE_PLACES_API_KEY) и Place ID.",
        placeId: "Google Place ID",
        placeIdHint: "Найдите Place ID для «מדאופטיק Medoptic» с помощью инструмента Google Place ID Finder.",
        showGoogle: "Показывать отзывы Google на сайте",
        typed: "Текстовый отзыв",
        googlePhoto: "Скриншот Google",
        googlePhotoHint: "Загрузите скриншот отзыва из Google. Он показывается как есть, без текста.",
        visible: "Показывать на сайте",
        pending: "Ожидает одобрения",
        ratingTitle: "Рейтинг Google (карточка с картой)",
        ratingHint: "Рейтинг и число отзывов рядом с картой. Оставьте 0, чтобы скрыть.",
        ratingValue: "Средняя оценка (напр. 4.9)",
        ratingCount: "Количество отзывов",
      },
      status: { pending: "Ожидает", approved: "Подтверждено", declined: "Отклонено", allStatuses: "Все статусы", allServices: "Все услуги" },
      gallery: { add: "Добавить фото", empty: "Пока нет изображений. Добавьте фото в карусель.", caption: "Подпись (необязательно)" },
      fields: {
        headline: "Заголовок",
        subtitle: "Подзаголовок",
        body: "Текст",
        sectionHeading: "Заголовок раздела",
        sectionDescription: "Описание раздела",
        teamMembers: "Сотрудники",
        addMember: "Добавить",
        removeMember: "Удалить",
        memberName: "Имя",
        memberTitle: "Должность",
        memberSpecialty: "Специализация",
        phone: "Телефон",
        email: "Эл. почта",
        address: "Адрес",
        hours: "Часы работы",
        hoursAuto: "Часы работы в подвале обновляются автоматически из раздела Админ → Расписание.",
        socialLinks: "Соцсети",
        addLink: "Добавить ссылку",
        linkLabel: "Название ссылки",
        previewLanguage: "Язык предпросмотра",
        visibleOnSite: "Показывать на сайте",
      },
      svc: {
        order: "Порядок",
        nameCol: "Название",
        visible: "На сайте",
        none: "Пока нет типов услуг.",
        addTitle: "Добавить тип услуги",
        editTitle: "Изменить тип услуги",
        name: "Название",
        description: "Описание (необязательно)",
        show: "Показывать услугу в форме записи",
        deleteTitle: "Удалить тип услуги",
        deleteWarn: "Удалить? Новые клиенты не смогут выбрать. Существующие записи останутся.",
        gallery: "Дополнительные фото",
        galleryHint: "показываются каруселью на полноэкранной странице услуги",
        addPhoto: "Добавить фото",
        detailBg: "Полноэкранный фон",
        detailBgHint: "показывается на весь экран при нажатии на карточку",
        cover: "Главное фото",
        coverHint: "показывается на карточке",
        setCover: "Сделать главным",
      },
      overview: { total: "Всего записей", thisMonth: "За месяц", latest: "Последние заявки", viewAll: "Показать все", none: "Пока нет записей." },
      queue: {
        booked: "Создано",
        customer: "Клиент",
        phone: "Телефон",
        service: "Услуга",
        appointment: "Приём",
        status: "Статус",
        actions: "Действия",
        none: "Нет подходящих записей.",
        details: "Детали записи",
        name: "Имя",
        email: "Эл. почта",
        reminderBy: "Напоминание",
        notes: "Примечания",
        notified: "Уведомление",
        duration: "Длительность",
        viewList: "Список",
        viewGrid: "Календарь",
        more: "ещё",
        dayNone: "В этот день нет записей.",
        setTime: "Перенести",
        setTimeDesc: "Ручное изменение времени приёма — клиент получит уведомление с новым временем.",
        dateTime: "Дата и время",
        dateTimeHint: "Клиент уже выбрал время на сайте; меняйте здесь только чтобы перенести приём.",
      },
    },
  },
};

export const LOCALES: Locale[] = ["he", "en", "ru"];
export const DEFAULT_LOCALE: Locale = "he";
