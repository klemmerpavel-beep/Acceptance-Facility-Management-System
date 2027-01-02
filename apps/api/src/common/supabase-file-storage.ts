import { Injectable, OnModuleInit } from "@nestjs/common";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { FileStorage } from "./file-storage";

/**
 * Адаптер Supabase Storage поверх порта FileStorage.
 *
 * Клиент не меняется: загрузка по-прежнему идёт через API, сервер всё ещё
 * пишет метаданные в Prisma и ведёт аудит. Меняется только место хранения
 * тела файла: с эфемерного диска Render — в бакет Supabase Storage, который
 * не пропадает при пересоздании инстанса.
 *
 * Переменные окружения: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * SUPABASE_STORAGE_BUCKET. Если заданы — используется Supabase, иначе
 * локальная файловая система (для разработки и обратной совместимости).
 */
@Injectable()
export class SupabaseFileStorage extends FileStorage implements OnModuleInit {
  private client: SupabaseClient | null = null;
  private bucket: string;

  constructor() {
    super();
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "priyomka-files";
  }

  onModuleInit(): void {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      // Переменные не заданы — хранилище не инициализировано, put/get/remove
      // упадут с понятной ошибкой, а не будут молча писать в локальную fs.
      return;
    }
    this.client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private requireClient(): SupabaseClient {
    if (this.client === null) {
      throw new Error(
        "Supabase Storage не настроен: задайте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY, " +
          "или используйте LocalFileStorage.",
      );
    }
    return this.client;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    const client = this.requireClient();
    const { error } = await client.storage
      .from(this.bucket)
      .upload(key, body, {
        contentType,
        cacheControl: "3600",
        upsert: true,
      });
    if (error) throw error;
  }

  async get(key: string): Promise<Buffer> {
    const client = this.requireClient();
    const { data, error } = await client.storage
      .from(this.bucket)
      .download(key);
    if (error) throw error;
    if (data === undefined) {
      throw new Error(`Файл не найден в хранилище: ${key}`);
    }
    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  async remove(key: string): Promise<void> {
    const client = this.requireClient();
    const { error } = await client.storage.from(this.bucket).remove([key]);
    if (error) throw error;
  }
}
