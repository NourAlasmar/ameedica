<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/** رسالة بريد بقالب المنصة؛ العنوان والنص يُترجمان بلغة المستلم (انظر App\Services\Mailer) */
class PlatformMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public string $template, public string $subjectKey, public array $replace = [], public array $data = []) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: __($this->subjectKey, $this->replace).' — '.config('platform.name'));
    }

    public function content(): Content
    {
        return new Content(view: "emails.{$this->template}", with: $this->data);
    }
}
