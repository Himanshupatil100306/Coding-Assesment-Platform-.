package com.codeszone.service;

public class OrganizerException extends RuntimeException {

    private final int status;
    private final String code;

    public OrganizerException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }
}
