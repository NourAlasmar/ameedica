<?php

return [
    'required' => 'حقل :attribute مطلوب.',
    'required_if' => 'حقل :attribute مطلوب.',
    'present' => 'حقل :attribute مطلوب.',
    'string' => 'حقل :attribute يجب أن يكون نصاً.',
    'email' => 'صيغة البريد الإلكتروني غير صحيحة.',
    'unique' => ':attribute مستخدم من قبل.',
    'confirmed' => 'تأكيد :attribute غير مطابق.',
    'integer' => 'حقل :attribute يجب أن يكون عدداً صحيحاً.',
    'numeric' => 'حقل :attribute يجب أن يكون رقماً.',
    'boolean' => 'قيمة :attribute غير صحيحة.',
    'array' => 'حقل :attribute غير صحيح.',
    'digits' => ':attribute يجب أن يتكون من :digits أرقام.',
    'current_password' => 'كلمة المرور الحالية غير صحيحة.',
    'image' => ':attribute يجب أن يكون صورة.',
    'date' => ':attribute ليس تاريخاً صحيحاً.',
    'in' => 'قيمة :attribute غير صحيحة.',
    'regex' => 'صيغة :attribute غير صحيحة.',
    'file' => ':attribute يجب أن يكون ملفاً.',
    'mimes' => 'نوع الملف غير مسموح. الأنواع المسموحة: :values.',
    'mimetypes' => 'نوع الملف غير مسموح. الأنواع المسموحة: :values.',
    'uploaded' => 'تعذّر رفع :attribute. تحقق من حجم الملف.',
    'between' => [
        'numeric' => ':attribute يجب أن يكون بين :min و :max.',
        'array' => ':attribute يجب أن يحتوي بين :min و :max عناصر.',
    ],
    'min' => [
        'numeric' => ':attribute يجب ألا يقل عن :min.',
        'string' => ':attribute يجب ألا يقل عن :min أحرف.',
        'array' => ':attribute يجب أن يحتوي :min عناصر على الأقل.',
    ],
    'max' => [
        'numeric' => ':attribute يجب ألا يزيد على :max.',
        'string' => ':attribute يجب ألا يزيد على :max حرفاً.',
        'array' => ':attribute يجب ألا يحتوي أكثر من :max عناصر.',
        'file' => 'حجم :attribute يجب ألا يتجاوز :max كيلوبايت.',
    ],
    'password' => [
        'min' => 'كلمة المرور يجب ألا تقل عن :min أحرف.',
    ],

    'accepted' => 'يجب الموافقة على :attribute.',

    'attributes' => [
        'terms' => 'الشروط والأحكام', 'meet_url' => 'رابط Google Meet', 'starts_at' => 'الموعد', 'duration_minutes' => 'المدة', 'video' => 'ملف الفيديو', 'email' => 'البريد الإلكتروني',
        'name' => 'الاسم', 'email' => 'البريد الإلكتروني', 'password' => 'كلمة المرور', 'role' => 'الدور',
        'title' => 'العنوان', 'description' => 'الوصف', 'category' => 'التصنيف', 'level' => 'المستوى', 'color' => 'اللون',
        'video' => 'الفيديو', 'file' => 'الملف', 'duration_minutes' => 'المدة', 'text' => 'نص السؤال', 'options' => 'الخيارات',
        'answer' => 'الإجابة', 'points' => 'الدرجة', 'pass_mark' => 'درجة النجاح', 'time_limit' => 'المدة',
        'question_ids' => 'الأسئلة', 'code' => 'الكود', 'percent' => 'نسبة الخصم', 'max_uses' => 'حد الاستخدام',
        'expires_at' => 'تاريخ الانتهاء', 'price' => 'السعر', 'rating' => 'التقييم', 'comment' => 'التعليق', 'headline' => 'النبذة', 'code' => 'الرمز', 'cover' => 'الصورة المميزة', 'phone' => 'رقم الهاتف', 'avatar' => 'الصورة الشخصية', 'current_password' => 'كلمة المرور الحالية', 'exam_date' => 'موعد الامتحان', 'body' => 'النص', 'section' => 'القسم', 'computer' => 'عدد الكمبيوترات', 'phone' => 'عدد الهواتف', 'tablet' => 'عدد التابلت',
    ],
];
