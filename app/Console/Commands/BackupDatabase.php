<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;

class BackupDatabase extends Command
{
    protected $signature = 'app:backup';

    protected $description = 'ينشئ نسخة احتياطية من قاعدة البيانات ويحذف النسخ القديمة';

    public function handle(): int
    {
        $dir = storage_path('app/backups');
        File::ensureDirectoryExists($dir);

        $connection = config('database.default');
        $config = config("database.connections.$connection");
        $stamp = now()->format('Y-m-d_His');

        if ($config['driver'] === 'sqlite') {
            $file = "$dir/backup_$stamp.sqlite";
            DB::statement('VACUUM INTO ?', [$file]);
        } elseif (in_array($config['driver'], ['mysql', 'mariadb'])) {
            $file = "$dir/backup_$stamp.sql";
            $result = Process::env(['MYSQL_PWD' => (string) $config['password']])->run([
                'mysqldump', '--single-transaction', '-h', $config['host'], '-P', (string) $config['port'],
                '-u', $config['username'], '--result-file='.$file, $config['database'],
            ]);
            if ($result->failed()) {
                $this->error('فشل mysqldump: '.$result->errorOutput());

                return self::FAILURE;
            }
        } else {
            $this->error("النسخ الاحتياطي غير مدعوم للمحرك {$config['driver']}");

            return self::FAILURE;
        }

        $files = collect(File::glob("$dir/backup_*"))->sortDesc()->values();
        $files->slice(config('platform.backups_keep'))->each(fn ($old) => File::delete($old));

        $this->info('تم إنشاء النسخة: '.basename($file));

        return self::SUCCESS;
    }
}
