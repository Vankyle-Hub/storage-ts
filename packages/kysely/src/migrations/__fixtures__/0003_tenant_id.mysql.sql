alter table `upload_sessions` add column tenant_id varchar(255);

alter table `files` add column tenant_id varchar(255);

create index idx_files_tenant_owner on files (tenant_id(191), owner_id(191));
